#!/usr/bin/env node

/**
 * Main CLI entry point using commander.js
 */

import { Command } from 'commander';
import { ConfigLoader } from './config';
import { Logger, RequestLogger } from './utils';
import { commandRegistry } from './commands';
import { CCCommand, CCDCommand, DevCommand, FixAllCommand, AddTestsCommand, OptimizeCommand } from './commands';
import { AliasGenerator } from './aliases';
import { ContextManager } from './context';
import { AgentOrchestrator } from './agents';
import { ProjectCodeConfig } from './types';
import * as path from 'path';

/**
 * CLI Application class
 */
class ProjectCodeCLI {
  private program: Command;
  private config?: ProjectCodeConfig;
  private contextManager?: ContextManager;
  private orchestrator?: AgentOrchestrator;
  private logger: Logger;

  constructor() {
    this.program = new Command();
    this.logger = Logger.getInstance();
    this.setupProgram();
  }

  /**
   * Initialize the CLI application
   */
  public async initialize(): Promise<void> {
    try {
      // Load configuration
      await this.loadConfiguration();

      // Initialize logger with config
      if (this.config) {
        this.logger.updateConfig(this.config.global.logging);
      }

      // Initialize context manager
      await this.initializeContextManager();

      // Initialize orchestrator
      this.initializeOrchestrator();

      // Register commands
      this.registerCommands();

      // Setup error handlers
      this.setupErrorHandlers();

      this.logger.debug('CLI application initialized');

    } catch (error) {
      console.error('Failed to initialize CLI:', (error as Error).message);
      process.exit(1);
    }
  }

  /**
   * Run the CLI with given arguments
   */
  public async run(argv: string[] = process.argv): Promise<void> {
    try {
      await this.initialize();
      await this.program.parseAsync(argv);
    } catch (error) {
      const cliError = error as Error;
      this.logger.error('CLI execution failed', { error: cliError.message, stack: cliError.stack });

      // Show user-friendly error message
      console.error(`\nError: ${cliError.message}`);

      if (process.env.NODE_ENV === 'development') {
        console.error('\nStack trace:');
        console.error(cliError.stack);
      }

      process.exit(1);
    }
  }

  /**
   * Setup the main command program
   */
  private setupProgram(): void {
    this.program
      .name('project-code')
      .description('AI-powered coding workspace CLI tool')
      .version(this.getVersion())
      .option('-v, --verbose', 'Enable verbose logging')
      .option('-c, --config <path>', 'Specify config file path')
      .option('--no-context', 'Disable context management')
      .hook('preAction', async (thisCommand) => {
        const options = thisCommand.opts();

        // Set up logging level
        if (options.verbose) {
          this.logger.updateConfig({ ...this.config?.global.logging, level: 'debug' } as any);
        }

        // Log command execution
        const commandName = thisCommand.name();
        const args = thisCommand.args;

        this.logger.debug('Command execution started', {
          command: commandName,
          args,
          options
        });
      });
  }

  /**
   * Load configuration from files
   */
  private async loadConfiguration(): Promise<void> {
    try {
      const configLoader = ConfigLoader.getInstance();
      const projectRoot = await this.findProjectRoot();

      this.config = await configLoader.loadConfig(projectRoot ?? undefined);

      this.logger.debug('Configuration loaded', {
        hasGlobal: !!this.config.global,
        hasLocal: !!this.config.local,
        hasProject: !!this.config.project
      });

    } catch (error) {
      this.logger.warn('Failed to load configuration, using defaults', error);

      // Create minimal default config
      this.config = {
        global: {
          defaultModel: 'auto',
          logging: {
            level: 'info',
            console: true,
            file: false
          },
          context: {
            maxTokens: 32000,
            autoClearThreshold: 0.8,
            persistence: true
          },
          commands: {
            skipPermissions: false,
            parallel: true,
            timeout: 30000
          }
        },
        local: {},
        project: {}
      };
    }
  }

  /**
   * Initialize context manager
   */
  private async initializeContextManager(): Promise<void> {
    if (!this.config || this.program.opts().noContext) {
      return;
    }

    try {
      const contextFile = this.config.global.context.contextFile ||
        path.join(process.cwd(), '.claude-context.json');

      this.contextManager = new ContextManager(this.config.global, contextFile);

      if (this.config.global.context.persistence) {
        await this.contextManager.load();
      }

      this.logger.debug('Context manager initialized', { contextFile });

    } catch (error) {
      this.logger.warn('Failed to initialize context manager', error);
    }
  }

  /**
   * Initialize task orchestrator
   */
  private initializeOrchestrator(): void {
    if (!this.config) {
      return;
    }

    try {
      this.orchestrator = new AgentOrchestrator({
        maxConcurrentTasks: this.config.global.commands.parallel ? 5 : 1,
        defaultTaskTimeout: this.config.global.commands.timeout,
      });

      this.logger.debug('Agent orchestrator initialized');

    } catch (error) {
      this.logger.warn('Failed to initialize orchestrator', error);
    }
  }

  /**
   * Register all commands
   */
  private registerCommands(): void {
    // Register core commands
    const coreCommands = [
      new CCCommand(),
      new CCDCommand(),
      new DevCommand(),
      new FixAllCommand(),
      new AddTestsCommand(),
      new OptimizeCommand(),
    ];

    for (const command of coreCommands) {
      commandRegistry.register(command);
    }

    // Register custom commands from config
    if (this.config?.local.customCommands) {
      commandRegistry.registerCustomCommands(this.config.local.customCommands);
    }

    if (this.config?.project.commands) {
      commandRegistry.registerCustomCommands(this.config.project.commands);
    }

    // Setup commands in commander
    this.setupCommanderCommands();

    // Add utility commands
    this.addUtilityCommands();
  }

  /**
   * Setup commander commands from registry
   */
  private setupCommanderCommands(): void {
    const commands = commandRegistry.getAll();

    for (const command of commands) {
      const cmd = this.program
        .command(command.name)
        .description(command.description);

      // Add aliases
      if (command.aliases) {
        cmd.aliases(command.aliases);
      }

      // Add options
      if (command.options) {
        for (const option of command.options) {
          cmd.option(option.flags, option.description, option.defaultValue);
        }
      }

      // Set action handler
      cmd.action(async (...args) => {
        const requestLogger = new RequestLogger(command.name, args.slice(0, -1));

        try {
          requestLogger.start();

          // Extract options (last argument is always options)
          const options = args[args.length - 1];
          const positionalArgs = args.slice(0, -1);

          const commandArgs = {
            args: positionalArgs,
            options,
            raw: args.join(' ')
          };

          // Execute command
          if ('safeExecute' in command && typeof (command as any).safeExecute === 'function') {
            const result = await (command as any).safeExecute(commandArgs);
            if (result.success) {
              requestLogger.success(result);
            } else {
              requestLogger.error(result.error || new Error('Command failed'));
              process.exit(result.exitCode);
            }
          } else {
            await command.execute(commandArgs);
            requestLogger.success({ success: true });
          }

        } catch (error) {
          requestLogger.error(error as Error);
          process.exit(1);
        }
      });
    }
  }

  /**
   * Add utility commands
   */
  private addUtilityCommands(): void {
    // Status command
    this.program
      .command('status')
      .description('Show Project Code status and configuration')
      .action(async () => {
        await this.showStatus();
      });

    // Config command
    this.program
      .command('config')
      .description('Manage configuration')
      .option('--show', 'Show current configuration')
      .option('--edit', 'Edit configuration file')
      .action(async (options) => {
        await this.handleConfigCommand(options);
      });

    // Alias management
    this.program
      .command('alias')
      .description('Manage shell aliases')
      .option('--install', 'Install aliases')
      .option('--uninstall', 'Uninstall aliases')
      .option('--show', 'Show current aliases')
      .action(async (options) => {
        await this.handleAliasCommand(options);
      });

    // Context management
    this.program
      .command('context')
      .description('Manage conversation context')
      .option('--clear', 'Clear context')
      .option('--show', 'Show context info')
      .option('--optimize', 'Optimize context')
      .action(async (options) => {
        await this.handleContextCommand(options);
      });

    // Completion scripts
    this.program
      .command('completion')
      .description('Generate shell completion scripts')
      .argument('<shell>', 'Shell type (bash, zsh, fish)')
      .action(async (shell) => {
        await this.generateCompletion(shell);
      });
  }

  /**
   * Show status information
   */
  private async showStatus(): Promise<void> {
    console.log('=== Project Code Status ===\n');

    // Version info
    console.log(`Version: ${this.getVersion()}`);

    // Configuration status
    console.log('\nConfiguration:');
    console.log(`  Global: ${this.config?.global ? '✓' : '✗'}`);
    console.log(`  Local: ${this.config?.local ? '✓' : '✗'}`);
    console.log(`  Project: ${this.config?.project ? '✓' : '✗'}`);

    // Context status
    if (this.contextManager) {
      const report = this.contextManager.getTokenUsageReport();
      console.log('\nContext:');
      console.log(`  Entries: ${report.totalEntries}`);
      console.log(`  Tokens: ${report.totalTokens}/${report.maxTokens} (${report.usagePercent.toFixed(1)}%)`);
      console.log(`  Status: ${report.isApproachingLimit ? '⚠ Approaching limit' : '✓ Good'}`);
    }

    // Orchestrator status
    if (this.orchestrator) {
      const stats = this.orchestrator.getStatistics();
      console.log('\nTasks:');
      console.log(`  Total: ${stats.totalTasks}`);
      console.log(`  Running: ${stats.runningTasks}`);
      console.log(`  Queue: ${stats.queueSize}`);
      console.log(`  Executors: ${stats.registeredExecutors.length}`);
    }

    // Commands status
    const { builtin, custom } = commandRegistry.getCommandsByCategory();
    console.log('\nCommands:');
    console.log(`  Built-in: ${builtin.length}`);
    console.log(`  Custom: ${custom.length}`);

    // Project info
    const projectRoot = await this.findProjectRoot();
    if (projectRoot) {
      console.log('\nProject:');
      console.log(`  Root: ${projectRoot}`);
      console.log(`  Type: ${await this.detectProjectType(projectRoot)}`);
    }
  }

  /**
   * Handle config command
   */
  private async handleConfigCommand(options: any): Promise<void> {
    if (options.show) {
      console.log('Configuration:');
      console.log(JSON.stringify(this.config, null, 2));
    } else if (options.edit) {
      console.log('Config editing not implemented yet');
    } else {
      console.log('Use --show to view config or --edit to modify');
    }
  }

  /**
   * Handle alias command
   */
  private async handleAliasCommand(options: any): Promise<void> {
    if (options.install) {
      try {
        const shellConfig = AliasGenerator.createShellConfig();
        await AliasGenerator.installAliases(shellConfig);
        console.log('✓ Aliases installed successfully');
        console.log('Restart your shell or run: source ~/.zshrc (or ~/.bashrc)');
      } catch (error) {
        console.error('Failed to install aliases:', (error as Error).message);
      }
    } else if (options.uninstall) {
      try {
        const shellConfig = AliasGenerator.createShellConfig();
        await AliasGenerator.uninstallAliases(shellConfig.rcFile);
        console.log('✓ Aliases uninstalled successfully');
      } catch (error) {
        console.error('Failed to uninstall aliases:', (error as Error).message);
      }
    } else if (options.show) {
      const shellConfig = AliasGenerator.createShellConfig();
      const aliases = AliasGenerator.generateAliases(shellConfig.type);
      console.log('Generated aliases:');
      console.log(aliases);
    } else {
      console.log('Use --install, --uninstall, or --show');
    }
  }

  /**
   * Handle context command
   */
  private async handleContextCommand(options: any): Promise<void> {
    if (!this.contextManager) {
      console.log('Context management is disabled');
      return;
    }

    if (options.clear) {
      this.contextManager.clear();
      await this.contextManager.save();
      console.log('✓ Context cleared');
    } else if (options.show) {
      const report = this.contextManager.getTokenUsageReport();
      console.log('Context Information:');
      console.log(`  Entries: ${report.totalEntries}`);
      console.log(`  Tokens: ${report.totalTokens}/${report.maxTokens}`);
      console.log(`  Usage: ${report.usagePercent.toFixed(1)}%`);
      console.log(`  Oldest Entry: ${report.oldestEntry?.toLocaleString()}`);
      console.log(`  Newest Entry: ${report.newestEntry?.toLocaleString()}`);
    } else if (options.optimize) {
      await this.contextManager.optimizeContext();
      console.log('✓ Context optimized');
    } else {
      console.log('Use --clear, --show, or --optimize');
    }
  }

  /**
   * Generate shell completion
   */
  private async generateCompletion(shell: string): Promise<void> {
    if (!['bash', 'zsh', 'fish'].includes(shell)) {
      console.error('Unsupported shell. Use: bash, zsh, or fish');
      return;
    }

    // This would generate actual completion scripts
    console.log(`# ${shell.toUpperCase()} completion for project-code`);
    console.log('# Add this to your shell configuration file');
    console.log();

    if (shell === 'bash') {
      console.log('complete -W "cc ccd dev fix-all add-tests optimize status config alias context" project-code');
    } else if (shell === 'zsh') {
      console.log('#compdef project-code');
      console.log('_project-code() {');
      console.log('  local commands=(cc ccd dev fix-all add-tests optimize status config alias context)');
      console.log('  _describe "commands" commands');
      console.log('}');
      console.log('compdef _project-code project-code');
    } else if (shell === 'fish') {
      console.log('complete -c project-code -f -a "cc ccd dev fix-all add-tests optimize status config alias context"');
    }
  }

  /**
   * Setup error handlers
   */
  private setupErrorHandlers(): void {
    process.on('uncaughtException', (error) => {
      this.logger.error('Uncaught exception', { error: error.message, stack: error.stack });
      console.error('\nUnexpected error occurred:', error.message);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason) => {
      this.logger.error('Unhandled rejection', { reason });
      console.error('\nUnhandled promise rejection:', reason);
      process.exit(1);
    });

    process.on('SIGINT', async () => {
      console.log('\n\nGracefully shutting down...');
      await this.cleanup();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      console.log('\n\nReceived SIGTERM, shutting down...');
      await this.cleanup();
      process.exit(0);
    });
  }

  /**
   * Cleanup resources
   */
  private async cleanup(): Promise<void> {
    try {
      if (this.contextManager) {
        await this.contextManager.dispose();
      }

      if (this.orchestrator) {
        await this.orchestrator.shutdown();
      }

      this.logger.info('CLI cleanup completed');
    } catch (error) {
      this.logger.error('Cleanup failed', error);
    }
  }

  /**
   * Find project root directory
   */
  private async findProjectRoot(): Promise<string | null> {
    const fs = require('fs/promises');
    let currentDir = process.cwd();
    const root = path.parse(currentDir).root;

    while (currentDir !== root) {
      try {
        const indicators = ['.git', 'package.json', '.claude.json'];
        for (const indicator of indicators) {
          await fs.access(path.join(currentDir, indicator));
          return currentDir;
        }
      } catch {
        // Continue searching
      }
      currentDir = path.dirname(currentDir);
    }

    return null;
  }

  /**
   * Detect project type
   */
  private async detectProjectType(projectRoot: string): Promise<string> {
    const fs = require('fs/promises');

    try {
      const packagePath = path.join(projectRoot, 'package.json');
      const packageContent = JSON.parse(await fs.readFile(packagePath, 'utf-8'));

      if (packageContent.devDependencies?.typescript || packageContent.dependencies?.typescript) {
        return 'TypeScript';
      }

      return 'JavaScript';
    } catch {
      return 'Unknown';
    }
  }

  /**
   * Get version from package.json
   */
  private getVersion(): string {
    try {
      const packagePath = path.join(__dirname, '..', 'package.json');
      const packageContent = require(packagePath);
      return packageContent.version || '1.0.0';
    } catch {
      return '1.0.0';
    }
  }
}

// Export for testing
export { ProjectCodeCLI };

// Run CLI if this file is executed directly
if (require.main === module) {
  const cli = new ProjectCodeCLI();
  cli.run().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}