/**
 * Token counter for context management
 */

import { ContextEntry } from '../types';
import { logger } from '../utils';

/**
 * Token counting utilities
 */
export class TokenCounter {
  // Approximate token to character ratios for different types
  private static readonly TOKEN_RATIOS = {
    text: 4,        // ~4 characters per token for regular text
    code: 3.5,      // Code is typically more token-dense
    json: 3,        // JSON is very token-dense
    markdown: 4.2,  // Markdown has some overhead
  };

  // Model-specific token limits
  private static readonly MODEL_LIMITS = {
    'claude-3-opus': 200000,
    'claude-3-sonnet': 200000,
    'claude-3-haiku': 200000,
    'gpt-4': 8192,
    'gpt-4-32k': 32768,
    'gpt-3.5-turbo': 4096,
    'gpt-3.5-turbo-16k': 16384,
  };

  /**
   * Estimate token count for text content
   */
  public static estimateTokens(content: string, contentType: 'text' | 'code' | 'json' | 'markdown' = 'text'): number {
    if (!content || content.length === 0) {
      return 0;
    }

    const ratio = this.TOKEN_RATIOS[contentType];
    const estimatedTokens = Math.ceil(content.length / ratio);

    // Apply adjustments based on content characteristics
    let adjustedTokens = estimatedTokens;

    // Adjust for code-specific patterns
    if (contentType === 'code') {
      // Code with many operators and symbols uses more tokens
      const symbolDensity = (content.match(/[{}();,=<>!&|+\-*/%]/g) || []).length / content.length;
      adjustedTokens = Math.ceil(estimatedTokens * (1 + symbolDensity * 0.3));
    }

    // Adjust for JSON structure
    if (contentType === 'json') {
      try {
        JSON.parse(content);
        // Valid JSON tends to be very token-dense due to structure
        adjustedTokens = Math.ceil(estimatedTokens * 1.1);
      } catch {
        // Invalid JSON, treat as text
        adjustedTokens = Math.ceil(content.length / this.TOKEN_RATIOS.text);
      }
    }

    logger.debug('Token estimation', {
      contentType,
      contentLength: content.length,
      estimatedTokens: adjustedTokens,
      ratio: content.length / adjustedTokens
    });

    return Math.max(1, adjustedTokens);
  }

  /**
   * Calculate total tokens for context entries
   */
  public static calculateContextTokens(entries: ContextEntry[]): number {
    return entries.reduce((total, entry) => total + entry.tokens, 0);
  }

  /**
   * Estimate tokens for a context entry
   */
  public static estimateEntryTokens(entry: Omit<ContextEntry, 'tokens'>): number {
    const contentType = this.detectContentType(entry.content, entry.type);
    return this.estimateTokens(entry.content, contentType);
  }

  /**
   * Get token limit for a model
   */
  public static getModelLimit(model: string): number {
    return this.MODEL_LIMITS[model as keyof typeof this.MODEL_LIMITS] || 32000; // Default limit
  }

  /**
   * Check if context is approaching token limit
   */
  public static isApproachingLimit(currentTokens: number, maxTokens: number, threshold: number = 0.8): boolean {
    return currentTokens >= maxTokens * threshold;
  }

  /**
   * Calculate how many entries to remove to get below threshold
   */
  public static calculateEntriestoRemove(
    entries: ContextEntry[],
    maxTokens: number,
    targetThreshold: number = 0.7
  ): number {
    const currentTokens = this.calculateContextTokens(entries);
    const targetTokens = maxTokens * targetThreshold;

    if (currentTokens <= targetTokens) {
      return 0;
    }

    const tokensToRemove = currentTokens - targetTokens;
    let removedTokens = 0;
    let entriesToRemove = 0;

    // Remove oldest entries first (FIFO)
    for (let i = 0; i < entries.length && removedTokens < tokensToRemove; i++) {
      removedTokens += entries[i].tokens;
      entriesToRemove++;
    }

    return entriesToRemove;
  }

  /**
   * Optimize entries by removing least important ones
   */
  public static optimizeEntries(
    entries: ContextEntry[],
    maxTokens: number,
    targetThreshold: number = 0.7
  ): ContextEntry[] {
    const currentTokens = this.calculateContextTokens(entries);
    const targetTokens = maxTokens * targetThreshold;

    if (currentTokens <= targetTokens) {
      return entries;
    }

    // Sort entries by importance (keep system and recent entries)
    const sortedEntries = [...entries].sort((a, b) => {
      // System entries are most important
      if (a.type === 'system' && b.type !== 'system') return -1;
      if (b.type === 'system' && a.type !== 'system') return 1;

      // Recent entries are more important
      return b.timestamp.getTime() - a.timestamp.getTime();
    });

    const optimizedEntries: ContextEntry[] = [];
    let totalTokens = 0;

    for (const entry of sortedEntries) {
      if (totalTokens + entry.tokens <= targetTokens) {
        optimizedEntries.push(entry);
        totalTokens += entry.tokens;
      }
    }

    // Restore chronological order
    optimizedEntries.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    logger.info('Context optimization completed', {
      originalEntries: entries.length,
      originalTokens: currentTokens,
      optimizedEntries: optimizedEntries.length,
      optimizedTokens: totalTokens,
      reductionPercent: ((currentTokens - totalTokens) / currentTokens * 100).toFixed(1)
    });

    return optimizedEntries;
  }

  /**
   * Create token usage report
   */
  public static createUsageReport(entries: ContextEntry[], maxTokens: number): TokenUsageReport {
    const totalTokens = this.calculateContextTokens(entries);
    const usagePercent = (totalTokens / maxTokens) * 100;

    const typeBreakdown = entries.reduce((acc, entry) => {
      if (!acc[entry.type]) {
        acc[entry.type] = { count: 0, tokens: 0 };
      }
      acc[entry.type].count++;
      acc[entry.type].tokens += entry.tokens;
      return acc;
    }, {} as Record<string, { count: number; tokens: number }>);

    return {
      totalEntries: entries.length,
      totalTokens,
      maxTokens,
      usagePercent,
      isApproachingLimit: this.isApproachingLimit(totalTokens, maxTokens),
      typeBreakdown,
      averageTokensPerEntry: entries.length > 0 ? totalTokens / entries.length : 0,
      oldestEntry: entries.length > 0 ? entries[0].timestamp : null,
      newestEntry: entries.length > 0 ? entries[entries.length - 1].timestamp : null,
    };
  }

  /**
   * Detect content type from content and entry type
   */
  private static detectContentType(content: string, entryType: string): 'text' | 'code' | 'json' | 'markdown' {
    // Check for JSON
    if (content.trim().startsWith('{') || content.trim().startsWith('[')) {
      try {
        JSON.parse(content);
        return 'json';
      } catch {
        // Not valid JSON, continue checking
      }
    }

    // Check for markdown
    if (content.includes('```') || content.includes('##') || content.includes('**')) {
      return 'markdown';
    }

    // Check for code patterns
    if (entryType === 'tool' || this.hasCodePatterns(content)) {
      return 'code';
    }

    return 'text';
  }

  /**
   * Check if content has code-like patterns
   */
  private static hasCodePatterns(content: string): boolean {
    const codeIndicators = [
      /function\s+\w+\s*\(/,
      /class\s+\w+/,
      /import\s+.*from/,
      /export\s+(default\s+)?/,
      /const\s+\w+\s*=/,
      /let\s+\w+\s*=/,
      /var\s+\w+\s*=/,
      /if\s*\(/,
      /for\s*\(/,
      /while\s*\(/,
      /<\w+.*>/,        // HTML/JSX tags
      /\w+:\s*\w+/,     // Type annotations
      /\/\*.*\*\//,     // Block comments
      /\/\/.*$/m,       // Line comments
    ];

    return codeIndicators.some(pattern => pattern.test(content));
  }
}

/**
 * Token usage report interface
 */
export interface TokenUsageReport {
  totalEntries: number;
  totalTokens: number;
  maxTokens: number;
  usagePercent: number;
  isApproachingLimit: boolean;
  typeBreakdown: Record<string, { count: number; tokens: number }>;
  averageTokensPerEntry: number;
  oldestEntry: Date | null;
  newestEntry: Date | null;
}

/**
 * Context compression utilities
 */
export class ContextCompressor {
  /**
   * Compress context entries by summarizing old content
   */
  public static async compressEntries(entries: ContextEntry[], _targetReduction: number = 0.3): Promise<ContextEntry[]> {
    const totalTokens = TokenCounter.calculateContextTokens(entries);
    // Target token reduction for compression
    // const targetTokens = totalTokens * (1 - targetReduction);

    // Find entries to compress (older, verbose entries)
    const compressionCandidates = entries
      .filter(entry => entry.type !== 'system' && entry.tokens > 500)
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
      .slice(0, Math.ceil(entries.length * 0.3));

    const compressedEntries = [...entries];

    for (const candidate of compressionCandidates) {
      const compressed = this.compressEntry(candidate);
      const index = compressedEntries.findIndex(e => e.id === candidate.id);
      if (index !== -1) {
        compressedEntries[index] = compressed;
      }
    }

    const newTotalTokens = TokenCounter.calculateContextTokens(compressedEntries);

    logger.info('Context compression completed', {
      originalTokens: totalTokens,
      compressedTokens: newTotalTokens,
      reductionPercent: ((totalTokens - newTotalTokens) / totalTokens * 100).toFixed(1),
      compressedEntries: compressionCandidates.length
    });

    return compressedEntries;
  }

  /**
   * Compress a single entry
   */
  private static compressEntry(entry: ContextEntry): ContextEntry {
    let compressedContent = entry.content;

    // Remove excessive whitespace
    compressedContent = compressedContent.replace(/\n\s*\n\s*\n/g, '\n\n');
    compressedContent = compressedContent.replace(/[ \t]+/g, ' ');

    // Truncate very long lines
    compressedContent = compressedContent
      .split('\n')
      .map(line => line.length > 200 ? line.substring(0, 200) + '...' : line)
      .join('\n');

    // If still too long, truncate and add summary
    if (compressedContent.length > 1000) {
      compressedContent = compressedContent.substring(0, 1000) +
        `\n\n[Content truncated - original was ${entry.content.length} characters]`;
    }

    return {
      ...entry,
      content: compressedContent,
      tokens: TokenCounter.estimateTokens(compressedContent, TokenCounter['detectContentType'](compressedContent, entry.type))
    };
  }
}