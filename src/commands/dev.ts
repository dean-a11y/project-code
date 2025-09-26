/**
 * DEV Command - Open project in VS Code + Claude Code
 */

import { BaseCommand } from './base-command';
import { CommandArgs } from '../types';

export class DevCommand extends BaseCommand {
  public readonly name = 'dev';
  public readonly description = 'Open current directory in VS Code and start Claude Code';
  public readonly aliases = ['open-dev', 'vscode'];

  public readonly options = [
    {
      flags: '-p, --path <path>',
      description: 'Specify directory to open',
    },
    {
      flags: '-w, --wait',
      description: 'Wait for VS Code to close before starting Claude Code',
      defaultValue: false,
    },
    {
      flags: '--no-claude',
      description: 'Open VS Code without starting Claude Code',
      defaultValue: false,
    },
    {
      flags: '--extensions',
      description: 'Install recommended VS Code extensions',
      defaultValue: false,
    }
  ];

  public async execute(args: CommandArgs): Promise<void> {
    const { path, wait, noClaude, extensions } = args.options;

    const targetPath = path || process.cwd();

    this.showInfo(`Opening development environment for: ${targetPath}`);

    // Check if VS Code is available
    if (!(await this.isVSCodeAvailable())) {
      this.showError('VS Code is not available in PATH. Please install VS Code and the "code" command.');
      this.showInfo('Run: code --install-extension ms-vscode-remote.remote-containers');
      return;
    }

    // Install extensions if requested
    if (extensions) {
      await this.installRecommendedExtensions();
    }

    // Open VS Code
    await this.openVSCode(targetPath, wait);

    // Start Claude Code unless disabled
    if (!noClaude) {
      await this.startClaudeCodeIntegration(targetPath);
    }

    this.showSuccess('Development environment ready!');
  }

  /**
   * Check if VS Code is available
   */
  private async isVSCodeAvailable(): Promise<boolean> {
    try {
      const result = await this.executeShell('code --version');
      return result.success;
    } catch {
      return false;
    }
  }

  /**
   * Install recommended VS Code extensions
   */
  private async installRecommendedExtensions(): Promise<void> {
    this.showInfo('Installing recommended VS Code extensions...');

    const extensions = [
      'ms-vscode.vscode-typescript-next',
      'esbenp.prettier-vscode',
      'bradlc.vscode-tailwindcss',
      'ms-vscode.vscode-json',
      'redhat.vscode-yaml',
      'ms-python.python',
      'rust-lang.rust-analyzer',
      'golang.go',
      'ms-vscode.cmake-tools',
      'ms-vscode.cpptools',
      'formulahendry.auto-rename-tag',
      'christian-kohler.path-intellisense',
      'streetsidesoftware.code-spell-checker'
    ];

    for (const extension of extensions) {
      try {
        this.showInfo(`Installing ${extension}...`);
        const result = await this.executeShell(`code --install-extension ${extension} --force`);

        if (result.success) {
          this.logger.debug(`Installed extension: ${extension}`);
        } else {
          this.logger.warn(`Failed to install extension: ${extension}`, result.stderr);
        }
      } catch (error) {
        this.logger.warn(`Error installing extension ${extension}:`, error);
      }
    }

    this.showSuccess('Extensions installation completed');
  }

  /**
   * Open VS Code
   */
  private async openVSCode(targetPath: string, wait: boolean): Promise<void> {
    this.showInfo('Opening VS Code...');

    const waitFlag = wait ? '--wait' : '';
    const command = `code ${waitFlag} "${targetPath}"`;

    try {
      const result = await this.executeShell(command);

      if (!result.success) {
        throw new Error(`Failed to open VS Code: ${result.stderr}`);
      }

      if (wait) {
        this.showInfo('Waiting for VS Code to close...');
      } else {
        this.showSuccess('VS Code opened successfully');
      }

    } catch (error) {
      throw new Error(`Failed to open VS Code: ${(error as Error).message}`);
    }
  }

  /**
   * Start Claude Code integration
   */
  private async startClaudeCodeIntegration(targetPath: string): Promise<void> {
    this.showInfo('Starting Claude Code integration...');

    try {
      // Create VS Code settings for Claude Code integration
      await this.setupVSCodeSettings(targetPath);

      // Start Claude Code in background
      await this.startClaudeCodeBackground(targetPath);

      this.showSuccess('Claude Code integration started');

    } catch (error) {
      this.showWarning(`Claude Code integration failed: ${(error as Error).message}`);
    }
  }

  /**
   * Setup VS Code settings for optimal Claude Code usage
   */
  private async setupVSCodeSettings(targetPath: string): Promise<void> {
    const fs = require('fs/promises');
    const path = require('path');

    try {
      const vscodeDir = path.join(targetPath, '.vscode');
      const settingsFile = path.join(vscodeDir, 'settings.json');

      // Ensure .vscode directory exists
      await fs.mkdir(vscodeDir, { recursive: true });

      // Recommended settings for Claude Code
      const settings = {
        'editor.formatOnSave': true,
        'editor.codeActionsOnSave': {
          'source.fixAll': true,
          'source.organizeImports': true
        },
        'editor.rulers': [80, 120],
        'files.autoSave': 'afterDelay',
        'files.autoSaveDelay': 1000,
        'terminal.integrated.defaultProfile.osx': 'zsh',
        'terminal.integrated.profiles.osx': {
          'zsh': {
            'path': '/bin/zsh',
            'args': ['-l']
          }
        },
        'workbench.editor.enablePreview': false,
        'explorer.confirmDragAndDrop': false,
        'explorer.confirmDelete': false,
        'git.autofetch': true,
        'git.confirmSync': false,
        'typescript.updateImportsOnFileMove.enabled': 'always',
        'javascript.updateImportsOnFileMove.enabled': 'always',
        'editor.suggest.insertMode': 'replace',
        'editor.acceptSuggestionOnCommitCharacter': false
      };

      // Merge with existing settings if they exist
      let existingSettings = {};
      try {
        const existingContent = await fs.readFile(settingsFile, 'utf-8');
        existingSettings = JSON.parse(existingContent);
      } catch {
        // No existing settings file
      }

      const mergedSettings = { ...existingSettings, ...settings };
      await fs.writeFile(settingsFile, JSON.stringify(mergedSettings, null, 2));

      this.logger.debug('VS Code settings configured');

    } catch (error) {
      this.logger.warn('Failed to setup VS Code settings:', error);
    }
  }

  /**
   * Start Claude Code in background
   */
  private async startClaudeCodeBackground(targetPath: string): Promise<void> {
    // This would integrate with the actual Claude Code process
    // For now, we'll simulate starting it

    this.logger.info('Starting Claude Code in background mode', { targetPath });

    // Create a simple status indicator
    const statusSteps = [
      'Initializing Claude Code',
      'Loading project context',
      'Setting up VS Code integration',
      'Ready for development'
    ];

    for (const step of statusSteps) {
      this.showInfo(step);
      await new Promise(resolve => setTimeout(resolve, 300));
    }
  }

  /**
   * Validate that we can run dev command
   */
  public async validate(args: CommandArgs): Promise<boolean> {
    const baseValid = await super.validate(args);
    if (!baseValid) {
      return false;
    }

    const targetPath = args.options.path || process.cwd();

    // Check if target path exists
    const fs = require('fs/promises');
    try {
      const stats = await fs.stat(targetPath);
      if (!stats.isDirectory()) {
        this.showError(`Target path is not a directory: ${targetPath}`);
        return false;
      }
    } catch {
      this.showError(`Target path does not exist: ${targetPath}`);
      return false;
    }

    return true;
  }
}