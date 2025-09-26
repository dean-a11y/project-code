/**
 * Agents orchestrator for managing AI-powered tasks
 */

import { v4 as uuidv4 } from 'uuid';
import { AgentTask } from '../types';
import { logger, PerformanceLogger } from '../utils';
import { EventEmitter } from 'events';

/**
 * Task status enum
 */
export enum TaskStatus {
  Pending = 'pending',
  Running = 'running',
  Completed = 'completed',
  Failed = 'failed',
}

/**
 * Agent task interface with extended properties
 */
export interface ExtendedAgentTask extends AgentTask {
  dependencies?: string[];
  priority: number;
  timeout?: number;
  retries: number;
  maxRetries: number;
  context?: Record<string, any>;
  executor?: string;
}

/**
 * Task execution context
 */
export interface TaskContext {
  taskId: string;
  projectRoot: string;
  environment: Record<string, string>;
  resources: Record<string, any>;
  abortController: AbortController;
}

/**
 * Task executor interface
 */
export interface TaskExecutor {
  name: string;
  canExecute(task: ExtendedAgentTask): boolean;
  execute(task: ExtendedAgentTask, context: TaskContext): Promise<any>;
  estimateTime?(task: ExtendedAgentTask): number;
  validateTask?(task: ExtendedAgentTask): Promise<boolean>;
}

/**
 * Orchestrator configuration
 */
export interface OrchestratorConfig {
  maxConcurrentTasks: number;
  defaultTaskTimeout: number;
  defaultMaxRetries: number;
  enableTaskQueue: boolean;
  priorityLevels: number;
}

/**
 * Agent orchestrator class
 */
export class AgentOrchestrator extends EventEmitter {
  private _tasks: Map<string, ExtendedAgentTask> = new Map();
  private _executors: Map<string, TaskExecutor> = new Map();
  private _runningTasks: Set<string> = new Set();
  private _taskQueue: ExtendedAgentTask[] = [];
  private _config: OrchestratorConfig;
  private _isProcessing: boolean = false;

  constructor(config: Partial<OrchestratorConfig> = {}) {
    super();

    this._config = {
      maxConcurrentTasks: 5,
      defaultTaskTimeout: 300000, // 5 minutes
      defaultMaxRetries: 3,
      enableTaskQueue: true,
      priorityLevels: 10,
      ...config,
    };

    // Start task processing
    this.startProcessing();

    logger.info('Agent orchestrator initialized', { config: this._config });
  }

  /**
   * Register a task executor
   */
  public registerExecutor(executor: TaskExecutor): void {
    this._executors.set(executor.name, executor);
    logger.debug('Task executor registered', { name: executor.name });
  }

  /**
   * Unregister a task executor
   */
  public unregisterExecutor(name: string): void {
    this._executors.delete(name);
    logger.debug('Task executor unregistered', { name });
  }

  /**
   * Create a new task
   */
  public createTask(
    name: string,
    description: string,
    options: Partial<ExtendedAgentTask> = {}
  ): string {
    const taskId = uuidv4();

    const task: ExtendedAgentTask = {
      id: taskId,
      name,
      description,
      status: 'pending',
      progress: 0,
      created: new Date(),
      updated: new Date(),
      priority: 5,
      retries: 0,
      maxRetries: this._config.defaultMaxRetries,
      timeout: this._config.defaultTaskTimeout,
      ...options,
    };

    this._tasks.set(taskId, task);

    if (this._config.enableTaskQueue) {
      this.addToQueue(task);
    }

    this.emit('taskCreated', task);
    logger.info('Task created', {
      taskId,
      name,
      priority: task.priority,
    });

    return taskId;
  }

  /**
   * Get task by ID
   */
  public getTask(taskId: string): ExtendedAgentTask | undefined {
    return this._tasks.get(taskId);
  }

  /**
   * Get all tasks
   */
  public getAllTasks(): ExtendedAgentTask[] {
    return Array.from(this._tasks.values());
  }

  /**
   * Get tasks by status
   */
  public getTasksByStatus(status: TaskStatus): ExtendedAgentTask[] {
    return Array.from(this._tasks.values()).filter(task => task.status === status);
  }

  /**
   * Update task progress
   */
  public updateTaskProgress(taskId: string, progress: number, message?: string): void {
    const task = this._tasks.get(taskId);
    if (!task) {
      return;
    }

    task.progress = Math.max(0, Math.min(100, progress));
    task.updated = new Date();

    if (message) {
      task.result = { ...task.result, message };
    }

    this._tasks.set(taskId, task);
    this.emit('taskProgress', task);

    logger.debug('Task progress updated', {
      taskId,
      progress,
      message,
    });
  }

  /**
   * Cancel a task
   */
  public async cancelTask(taskId: string, reason?: string): Promise<boolean> {
    const task = this._tasks.get(taskId);
    if (!task) {
      return false;
    }

    // Remove from queue if pending
    if (task.status === 'pending') {
      this._taskQueue = this._taskQueue.filter(t => t.id !== taskId);
    }

    // Update task status
    task.status = 'failed';
    task.error = new Error(reason || 'Task cancelled');
    task.updated = new Date();
    this._tasks.set(taskId, task);

    // Remove from running tasks
    this._runningTasks.delete(taskId);

    this.emit('taskCancelled', task);
    logger.info('Task cancelled', { taskId, reason });

    return true;
  }

  /**
   * Execute a task immediately (bypass queue)
   */
  public async executeTask(taskId: string, context?: Partial<TaskContext>): Promise<any> {
    const task = this._tasks.get(taskId);
    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }

    if (task.status === 'running') {
      throw new Error(`Task already running: ${taskId}`);
    }

    return await this.runTask(task, context);
  }

  /**
   * Wait for task completion
   */
  public async waitForTask(taskId: string, timeout?: number): Promise<ExtendedAgentTask> {
    const task = this._tasks.get(taskId);
    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }

    if (task.status === 'completed' || task.status === 'failed') {
      return task;
    }

    return new Promise((resolve, reject) => {
      const timeoutId = timeout ? setTimeout(() => {
        reject(new Error(`Task timeout: ${taskId}`));
      }, timeout) : null;

      const onComplete = (completedTask: ExtendedAgentTask) => {
        if (completedTask.id === taskId) {
          if (timeoutId) clearTimeout(timeoutId);
          this.off('taskCompleted', onComplete);
          this.off('taskFailed', onFailed);
          resolve(completedTask);
        }
      };

      const onFailed = (failedTask: ExtendedAgentTask) => {
        if (failedTask.id === taskId) {
          if (timeoutId) clearTimeout(timeoutId);
          this.off('taskCompleted', onComplete);
          this.off('taskFailed', onFailed);
          resolve(failedTask);
        }
      };

      this.on('taskCompleted', onComplete);
      this.on('taskFailed', onFailed);
    });
  }

  /**
   * Get orchestrator statistics
   */
  public getStatistics(): {
    totalTasks: number;
    tasksByStatus: Record<TaskStatus, number>;
    queueSize: number;
    runningTasks: number;
    registeredExecutors: string[];
  } {
    const tasks = Array.from(this._tasks.values());
    const tasksByStatus = tasks.reduce((acc, task) => {
      acc[task.status as TaskStatus] = (acc[task.status as TaskStatus] || 0) + 1;
      return acc;
    }, {} as Record<TaskStatus, number>);

    return {
      totalTasks: this._tasks.size,
      tasksByStatus,
      queueSize: this._taskQueue.length,
      runningTasks: this._runningTasks.size,
      registeredExecutors: Array.from(this._executors.keys()),
    };
  }

  /**
   * Clear completed tasks
   */
  public clearCompletedTasks(): number {
    const completedTasks = Array.from(this._tasks.entries())
      .filter(([_, task]) => task.status === 'completed')
      .map(([id, _]) => id);

    for (const taskId of completedTasks) {
      this._tasks.delete(taskId);
    }

    logger.info('Cleared completed tasks', { count: completedTasks.length });
    return completedTasks.length;
  }

  /**
   * Shutdown orchestrator
   */
  public async shutdown(): Promise<void> {
    this._isProcessing = false;

    // Cancel all running tasks
    const runningTasks = Array.from(this._runningTasks);
    for (const taskId of runningTasks) {
      await this.cancelTask(taskId, 'Orchestrator shutdown');
    }

    // Clear task queue
    this._taskQueue = [];

    this.emit('shutdown');
    logger.info('Agent orchestrator shutdown completed');
  }

  /**
   * Add task to execution queue
   */
  private addToQueue(task: ExtendedAgentTask): void {
    // Insert task based on priority (higher priority first)
    const insertIndex = this._taskQueue.findIndex(t => t.priority < task.priority);

    if (insertIndex === -1) {
      this._taskQueue.push(task);
    } else {
      this._taskQueue.splice(insertIndex, 0, task);
    }

    logger.debug('Task added to queue', {
      taskId: task.id,
      priority: task.priority,
      queuePosition: insertIndex === -1 ? this._taskQueue.length - 1 : insertIndex,
    });
  }

  /**
   * Start task processing loop
   */
  private startProcessing(): void {
    this._isProcessing = true;

    const processLoop = async () => {
      while (this._isProcessing) {
        try {
          await this.processNextTask();
        } catch (error) {
          logger.error('Error in task processing loop', error);
        }

        // Small delay to prevent busy waiting
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    };

    processLoop();
  }

  /**
   * Process next task in queue
   */
  private async processNextTask(): Promise<void> {
    if (this._runningTasks.size >= this._config.maxConcurrentTasks || this._taskQueue.length === 0) {
      return;
    }

    // Find next available task (considering dependencies)
    const availableTaskIndex = this._taskQueue.findIndex(task =>
      this.canExecuteTask(task)
    );

    if (availableTaskIndex === -1) {
      return;
    }

    const task = this._taskQueue.splice(availableTaskIndex, 1)[0];
    await this.runTask(task);
  }

  /**
   * Check if task can be executed (dependencies met)
   */
  private canExecuteTask(task: ExtendedAgentTask): boolean {
    if (!task.dependencies || task.dependencies.length === 0) {
      return true;
    }

    return task.dependencies.every(depId => {
      const depTask = this._tasks.get(depId);
      return depTask && depTask.status === 'completed';
    });
  }

  /**
   * Run a specific task
   */
  private async runTask(task: ExtendedAgentTask, contextOverride?: Partial<TaskContext>): Promise<any> {
    this._runningTasks.add(task.id);

    // Update task status
    task.status = 'running';
    task.updated = new Date();
    this._tasks.set(task.id, task);

    this.emit('taskStarted', task);

    const perfLogger = new PerformanceLogger(`task-${task.name}`, {
      taskId: task.id,
      name: task.name,
    });

    try {
      // Find appropriate executor
      const executor = this.findExecutor(task);
      if (!executor) {
        throw new Error(`No executor found for task: ${task.name}`);
      }

      // Create execution context
      const context: TaskContext = {
        taskId: task.id,
        projectRoot: process.cwd(),
        environment: process.env as Record<string, string>,
        resources: {},
        abortController: new AbortController(),
        ...contextOverride,
      };

      // Set up timeout
      const timeoutId = task.timeout ? setTimeout(() => {
        context.abortController.abort();
      }, task.timeout) : null;

      try {
        // Validate task if executor supports it
        if (executor.validateTask) {
          const isValid = await executor.validateTask(task);
          if (!isValid) {
            throw new Error('Task validation failed');
          }
        }

        // Execute task
        const result = await executor.execute(task, context);

        // Clear timeout
        if (timeoutId) clearTimeout(timeoutId);

        // Update task with result
        task.status = 'completed';
        task.progress = 100;
        task.result = result;
        task.updated = new Date();
        this._tasks.set(task.id, task);

        this.emit('taskCompleted', task);
        perfLogger.complete({ result });

        logger.info('Task completed successfully', {
          taskId: task.id,
          name: task.name,
          duration: Date.now() - task.created.getTime(),
        });

        return result;

      } catch (executeError) {
        if (timeoutId) clearTimeout(timeoutId);
        throw executeError;
      }

    } catch (error) {
      const taskError = error as Error;

      // Check if we should retry
      if (task.retries < task.maxRetries) {
        task.retries++;
        task.status = 'pending';
        task.updated = new Date();
        this._tasks.set(task.id, task);

        // Add back to queue for retry
        this.addToQueue(task);

        logger.warn('Task failed, retrying', {
          taskId: task.id,
          attempt: task.retries,
          maxRetries: task.maxRetries,
          error: taskError.message,
        });

      } else {
        // Mark task as failed
        task.status = 'failed';
        task.error = taskError;
        task.updated = new Date();
        this._tasks.set(task.id, task);

        this.emit('taskFailed', task);
        perfLogger.error(taskError);

        logger.error('Task failed permanently', {
          taskId: task.id,
          name: task.name,
          error: taskError.message,
        });
      }

      throw taskError;

    } finally {
      this._runningTasks.delete(task.id);
    }
  }

  /**
   * Find appropriate executor for task
   */
  private findExecutor(task: ExtendedAgentTask): TaskExecutor | null {
    // Check if specific executor is requested
    if (task.executor) {
      return this._executors.get(task.executor) || null;
    }

    // Find first executor that can handle the task
    for (const executor of this._executors.values()) {
      if (executor.canExecute(task)) {
        return executor;
      }
    }

    return null;
  }
}