/**
 * Core type definitions for Project Code CLI
 */

export interface ICommand {
  /** Command name (e.g., 'cc', 'dev') */
  name: string;
  /** Command description for help text */
  description: string;
  /** Command aliases */
  aliases?: string[];
  /** Command options/flags */
  options?: CommandOption[];
  /** Execute the command */
  execute(args: CommandArgs): Promise<void>;
  /** Validate command arguments */
  validate?(args: CommandArgs): Promise<boolean>;
}

export interface CommandOption {
  /** Option flag (e.g., '-v', '--verbose') */
  flags: string;
  /** Option description */
  description: string;
  /** Default value */
  defaultValue?: any;
  /** Option is required */
  required?: boolean;
}

export interface CommandArgs {
  /** Positional arguments */
  args: string[];
  /** Named options/flags */
  options: Record<string, any>;
  /** Raw command string */
  raw?: string;
}

export interface ProjectCodeConfig {
  /** Global configuration */
  global: GlobalConfig;
  /** Local user configuration */
  local: LocalConfig;
  /** Project-specific configuration */
  project: ProjectConfig;
}

export interface GlobalConfig {
  /** Default model to use */
  defaultModel: 'opus' | 'sonnet' | 'auto';
  /** Logging configuration */
  logging: LoggingConfig;
  /** Context management settings */
  context: ContextConfig;
  /** Default commands configuration */
  commands: CommandsConfig;
}

export interface LocalConfig {
  /** User preferences override */
  preferences?: Partial<GlobalConfig>;
  /** Custom command definitions */
  customCommands?: Record<string, CustomCommand>;
  /** Shell configuration */
  shell?: ShellConfig;
}

export interface ProjectConfig {
  /** Project name */
  name?: string;
  /** Project type (react, node, python, etc.) */
  type?: string;
  /** Project-specific commands */
  commands?: Record<string, CustomCommand>;
  /** Context settings for this project */
  context?: Partial<ContextConfig>;
  /** Build and run scripts */
  scripts?: Record<string, string>;
}

export interface LoggingConfig {
  /** Log level */
  level: 'error' | 'warn' | 'info' | 'debug';
  /** Log to file */
  file?: boolean;
  /** Log file path */
  filePath?: string;
  /** Console logging */
  console: boolean;
}

export interface ContextConfig {
  /** Maximum context size (tokens) */
  maxTokens: number;
  /** Auto-clear threshold (percentage) */
  autoClearThreshold: number;
  /** Context persistence */
  persistence: boolean;
  /** Context file path */
  contextFile?: string;
}

export interface CommandsConfig {
  /** Skip permissions prompts */
  skipPermissions: boolean;
  /** Enable parallel execution */
  parallel: boolean;
  /** Default timeout (ms) */
  timeout: number;
}

export interface CustomCommand {
  /** Command description */
  description: string;
  /** Command to execute */
  command: string;
  /** Working directory */
  cwd?: string;
  /** Environment variables */
  env?: Record<string, string>;
  /** Requires confirmation */
  confirm?: boolean;
}

export interface ShellConfig {
  /** Shell type */
  type: 'bash' | 'zsh' | 'fish';
  /** Shell RC file path */
  rcFile: string;
  /** Aliases configuration */
  aliases: AliasConfig;
}

export interface AliasConfig {
  /** Enable aliases */
  enabled: boolean;
  /** Custom alias prefix */
  prefix?: string;
  /** Additional aliases */
  custom?: Record<string, string>;
}

export interface ContextState {
  /** Current context tokens */
  tokens: number;
  /** Context history */
  history: ContextEntry[];
  /** Project information */
  project?: ProjectInfo;
  /** Active tasks */
  activeTasks: string[];
  /** Last updated timestamp */
  lastUpdated: Date;
}

export interface ContextEntry {
  /** Entry ID */
  id: string;
  /** Entry type */
  type: 'user' | 'assistant' | 'system' | 'tool';
  /** Entry content */
  content: string;
  /** Token count */
  tokens: number;
  /** Timestamp */
  timestamp: Date;
  /** Associated files */
  files?: string[];
}

export interface ProjectInfo {
  /** Project root path */
  root: string;
  /** Project name */
  name: string;
  /** Project type */
  type: string;
  /** Git repository info */
  git?: GitInfo;
  /** Package.json info */
  package?: PackageInfo;
}

export interface GitInfo {
  /** Current branch */
  branch: string;
  /** Repository URL */
  remote?: string;
  /** Has uncommitted changes */
  dirty: boolean;
  /** Last commit hash */
  lastCommit?: string;
}

export interface PackageInfo {
  /** Package name */
  name: string;
  /** Package version */
  version: string;
  /** Package description */
  description?: string;
  /** Main entry point */
  main?: string;
  /** Available scripts */
  scripts?: Record<string, string>;
}

export interface AgentTask {
  /** Task ID */
  id: string;
  /** Task name */
  name: string;
  /** Task description */
  description: string;
  /** Task status */
  status: 'pending' | 'running' | 'completed' | 'failed';
  /** Task progress (0-100) */
  progress: number;
  /** Task result */
  result?: any;
  /** Task error */
  error?: Error;
  /** Created timestamp */
  created: Date;
  /** Updated timestamp */
  updated: Date;
}

export interface ExecutionResult {
  /** Success status */
  success: boolean;
  /** Exit code */
  exitCode: number;
  /** Standard output */
  stdout?: string;
  /** Standard error */
  stderr?: string;
  /** Execution time (ms) */
  duration: number;
  /** Error details */
  error?: Error;
}

export interface FileOperation {
  /** Operation type */
  type: 'read' | 'write' | 'delete' | 'move' | 'copy';
  /** Source path */
  source: string;
  /** Target path (for move/copy) */
  target?: string;
  /** File content (for write) */
  content?: string;
  /** Operation options */
  options?: Record<string, any>;
}

export interface ValidationResult {
  /** Is valid */
  valid: boolean;
  /** Validation errors */
  errors: ValidationError[];
  /** Validation warnings */
  warnings: ValidationError[];
}

export interface ValidationError {
  /** Error field/path */
  field: string;
  /** Error message */
  message: string;
  /** Error code */
  code?: string;
  /** Error value */
  value?: any;
}

export type LogLevel = 'error' | 'warn' | 'info' | 'debug';

export type ModelType = 'opus' | 'sonnet' | 'auto';

export type ShellType = 'bash' | 'zsh' | 'fish';

export type CommandStatus = 'pending' | 'running' | 'completed' | 'failed';