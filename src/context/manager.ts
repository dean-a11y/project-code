/**
 * Context manager for handling conversation context and token management
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { ContextState, ContextEntry, ProjectInfo, GlobalConfig } from '../types';
import { TokenCounter, ContextCompressor } from './token-counter';
import { createContextLogger } from '../utils';
import winston from 'winston';

/**
 * Context manager class
 */
export class ContextManager {
  private _state: ContextState;
  private _config: GlobalConfig;
  private _contextFile?: string;
  private _isDirty: boolean = false;
  private _autoSaveInterval?: NodeJS.Timeout;
  private logger: winston.Logger;

  constructor(config: GlobalConfig, contextFile?: string) {
    this._config = config;
    this._contextFile = contextFile;
    this.logger = createContextLogger('main');

    this._state = {
      tokens: 0,
      history: [],
      activeTasks: [],
      lastUpdated: new Date(),
    };

    this.startAutoSave();
  }

  /**
   * Get current context state
   */
  public getState(): Readonly<ContextState> {
    return { ...this._state };
  }

  /**
   * Add entry to context
   */
  public addEntry(entry: Omit<ContextEntry, 'id' | 'tokens' | 'timestamp'>): void {
    const tempEntry = {
      ...entry,
      id: uuidv4(),
      timestamp: new Date()
    };
    const tokens = TokenCounter.estimateEntryTokens(tempEntry);

    const contextEntry: ContextEntry = {
      ...tempEntry,
      tokens
    };

    this._state.history.push(contextEntry);
    this._state.tokens += tokens;
    this._state.lastUpdated = new Date();
    this._isDirty = true;

    this.logger.debug('Added context entry', {
      type: contextEntry.type,
      tokens,
      totalTokens: this._state.tokens,
      entryId: contextEntry.id
    });

    // Check if we need to optimize context
    this.checkTokenLimits();
  }

  /**
   * Add multiple entries at once
   */
  public addEntries(entries: Array<Omit<ContextEntry, 'id' | 'tokens' | 'timestamp'>>): void {
    for (const entry of entries) {
      this.addEntry(entry);
    }
  }

  /**
   * Remove entry by ID
   */
  public removeEntry(id: string): boolean {
    const index = this._state.history.findIndex(entry => entry.id === id);

    if (index === -1) {
      return false;
    }

    const removedEntry = this._state.history.splice(index, 1)[0];
    this._state.tokens -= removedEntry.tokens;
    this._state.lastUpdated = new Date();
    this._isDirty = true;

    this.logger.debug('Removed context entry', {
      entryId: id,
      tokens: removedEntry.tokens,
      totalTokens: this._state.tokens
    });

    return true;
  }

  /**
   * Clear all context
   */
  public clear(): void {
    const entriesRemoved = this._state.history.length;
    const tokensCleared = this._state.tokens;

    this._state.history = [];
    this._state.tokens = 0;
    this._state.activeTasks = [];
    this._state.lastUpdated = new Date();
    this._isDirty = true;

    this.logger.info('Context cleared', {
      entriesRemoved,
      tokensCleared
    });
  }

  /**
   * Get context entries with optional filtering
   */
  public getEntries(options?: {
    type?: string;
    since?: Date;
    limit?: number;
  }): ContextEntry[] {
    let entries = [...this._state.history];

    if (options?.type) {
      entries = entries.filter(entry => entry.type === options.type);
    }

    if (options?.since) {
      entries = entries.filter(entry => entry.timestamp >= options.since!);
    }

    if (options?.limit) {
      entries = entries.slice(-options.limit);
    }

    return entries;
  }

  /**
   * Get recent entries (last N entries)
   */
  public getRecentEntries(count: number = 10): ContextEntry[] {
    return this._state.history.slice(-count);
  }

  /**
   * Search entries by content
   */
  public searchEntries(query: string, options?: {
    type?: string;
    caseSensitive?: boolean;
    regex?: boolean;
  }): ContextEntry[] {
    const caseSensitive = options?.caseSensitive ?? false;
    const isRegex = options?.regex ?? false;

    let searchPattern: RegExp;

    try {
      if (isRegex) {
        searchPattern = new RegExp(query, caseSensitive ? 'g' : 'gi');
      } else {
        const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        searchPattern = new RegExp(escapedQuery, caseSensitive ? 'g' : 'gi');
      }
    } catch (error) {
      this.logger.warn('Invalid search pattern, using literal search', { query });
      const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      searchPattern = new RegExp(escapedQuery, 'gi');
    }

    let entries = this._state.history.filter(entry =>
      searchPattern.test(entry.content)
    );

    if (options?.type) {
      entries = entries.filter(entry => entry.type === options.type);
    }

    return entries;
  }

  /**
   * Set project information
   */
  public setProject(project: ProjectInfo): void {
    this._state.project = project;
    this._state.lastUpdated = new Date();
    this._isDirty = true;

    this.logger.info('Project information set', {
      name: project.name,
      type: project.type,
      root: project.root
    });
  }

  /**
   * Add active task
   */
  public addTask(task: string): void {
    if (!this._state.activeTasks.includes(task)) {
      this._state.activeTasks.push(task);
      this._state.lastUpdated = new Date();
      this._isDirty = true;

      this.logger.debug('Task added', { task });
    }
  }

  /**
   * Remove active task
   */
  public removeTask(task: string): boolean {
    const index = this._state.activeTasks.indexOf(task);

    if (index !== -1) {
      this._state.activeTasks.splice(index, 1);
      this._state.lastUpdated = new Date();
      this._isDirty = true;

      this.logger.debug('Task removed', { task });
      return true;
    }

    return false;
  }

  /**
   * Get token usage report
   */
  public getTokenUsageReport(): import('./token-counter').TokenUsageReport {
    return TokenCounter.createUsageReport(this._state.history, this._config.context.maxTokens);
  }

  /**
   * Optimize context by removing less important entries
   */
  public async optimizeContext(targetThreshold: number = 0.7): Promise<void> {
    const originalTokens = this._state.tokens;
    const originalEntries = this._state.history.length;

    // Use token counter optimization
    this._state.history = TokenCounter.optimizeEntries(
      this._state.history,
      this._config.context.maxTokens,
      targetThreshold
    );

    // Recalculate total tokens
    this._state.tokens = TokenCounter.calculateContextTokens(this._state.history);
    this._state.lastUpdated = new Date();
    this._isDirty = true;

    this.logger.info('Context optimized', {
      originalEntries,
      originalTokens,
      optimizedEntries: this._state.history.length,
      optimizedTokens: this._state.tokens
    });
  }

  /**
   * Compress context to reduce token usage
   */
  public async compressContext(targetReduction: number = 0.3): Promise<void> {
    const originalTokens = this._state.tokens;

    this._state.history = await ContextCompressor.compressEntries(
      this._state.history,
      targetReduction
    );

    this._state.tokens = TokenCounter.calculateContextTokens(this._state.history);
    this._state.lastUpdated = new Date();
    this._isDirty = true;

    this.logger.info('Context compressed', {
      originalTokens,
      compressedTokens: this._state.tokens,
      reduction: originalTokens - this._state.tokens
    });
  }

  /**
   * Save context to file
   */
  public async save(): Promise<void> {
    if (!this._contextFile || !this._isDirty) {
      return;
    }

    try {
      // Ensure directory exists
      await fs.mkdir(path.dirname(this._contextFile), { recursive: true });

      // Save state to file
      await fs.writeFile(this._contextFile, JSON.stringify(this._state, null, 2));

      this._isDirty = false;

      this.logger.debug('Context saved to file', {
        file: this._contextFile,
        entries: this._state.history.length,
        tokens: this._state.tokens
      });

    } catch (error) {
      this.logger.error('Failed to save context', { error, file: this._contextFile });
      throw error;
    }
  }

  /**
   * Load context from file
   */
  public async load(): Promise<void> {
    if (!this._contextFile) {
      return;
    }

    try {
      const content = await fs.readFile(this._contextFile, 'utf-8');
      const loadedState = JSON.parse(content);

      // Validate and restore state
      this._state = {
        tokens: loadedState.tokens || 0,
        history: (loadedState.history || []).map((entry: any) => ({
          ...entry,
          timestamp: new Date(entry.timestamp),
        })),
        project: loadedState.project,
        activeTasks: loadedState.activeTasks || [],
        lastUpdated: new Date(loadedState.lastUpdated || new Date()),
      };

      // Recalculate tokens to ensure accuracy
      this._state.tokens = TokenCounter.calculateContextTokens(this._state.history);

      this._isDirty = false;

      this.logger.info('Context loaded from file', {
        file: this._contextFile,
        entries: this._state.history.length,
        tokens: this._state.tokens
      });

    } catch (error) {
      if ((error as any).code === 'ENOENT') {
        this.logger.debug('Context file not found, starting with empty context');
      } else {
        this.logger.error('Failed to load context', { error, file: this._contextFile });
        throw error;
      }
    }
  }

  /**
   * Create a context snapshot for backup
   */
  public createSnapshot(): ContextState {
    return JSON.parse(JSON.stringify(this._state));
  }

  /**
   * Restore from context snapshot
   */
  public restoreSnapshot(snapshot: ContextState): void {
    this._state = {
      ...snapshot,
      history: snapshot.history.map(entry => ({
        ...entry,
        timestamp: new Date(entry.timestamp),
      })),
      lastUpdated: new Date(),
    };

    this._isDirty = true;

    this.logger.info('Context restored from snapshot', {
      entries: this._state.history.length,
      tokens: this._state.tokens
    });
  }

  /**
   * Dispose of the context manager
   */
  public async dispose(): Promise<void> {
    // Stop auto-save
    if (this._autoSaveInterval) {
      clearInterval(this._autoSaveInterval);
    }

    // Save if dirty
    if (this._isDirty) {
      await this.save();
    }

    this.logger.debug('Context manager disposed');
  }

  /**
   * Check token limits and auto-optimize if needed
   */
  private checkTokenLimits(): void {
    const isApproaching = TokenCounter.isApproachingLimit(
      this._state.tokens,
      this._config.context.maxTokens,
      this._config.context.autoClearThreshold
    );

    if (isApproaching) {
      this.logger.warn('Approaching token limit, auto-optimizing context', {
        currentTokens: this._state.tokens,
        maxTokens: this._config.context.maxTokens,
        threshold: this._config.context.autoClearThreshold
      });

      // Optimize context automatically
      this.optimizeContext(0.6).catch(error => {
        this.logger.error('Auto-optimization failed', error);
      });
    }
  }

  /**
   * Start auto-save interval
   */
  private startAutoSave(): void {
    if (this._config.context.persistence && this._contextFile) {
      this._autoSaveInterval = setInterval(() => {
        if (this._isDirty) {
          this.save().catch(error => {
            this.logger.error('Auto-save failed', error);
          });
        }
      }, 30000); // Save every 30 seconds
    }
  }
}