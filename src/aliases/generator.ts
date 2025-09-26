/**
 * Shell alias generator and installer
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { ShellType, ShellConfig } from '../types';
import { logger } from '../utils';

/**
 * Shell alias generator class
 */
export class AliasGenerator {
  private static readonly DEFAULT_ALIASES = {
    // Core commands
    'cc': 'project-code cc',
    'ccd': 'project-code ccd',
    'dev': 'project-code dev',
    'cchelp': 'project-code --help',

    // Development shortcuts
    'fix-all': 'project-code fix-all',
    'add-tests': 'project-code add-tests',
    'optimize': 'project-code optimize',
    'analyze': 'project-code analyze',

    // Quick actions
    'quick-fix': 'project-code fix-all -t lint,format --force',
    'quick-test': 'project-code add-tests --coverage',
    'quick-deploy': 'project-code deploy --fast',
  };

  /**
   * Detect current shell type
   */
  public static detectShell(): ShellType {
    const shell = process.env.SHELL || '';

    if (shell.includes('zsh')) {
      return 'zsh';
    } else if (shell.includes('bash')) {
      return 'bash';
    } else if (shell.includes('fish')) {
      return 'fish';
    }

    // Default to zsh on macOS, bash elsewhere
    return process.platform === 'darwin' ? 'zsh' : 'bash';
  }

  /**
   * Get shell RC file path
   */
  public static getShellRCPath(shellType?: ShellType): string {
    const shell = shellType || this.detectShell();
    const homeDir = os.homedir();

    switch (shell) {
      case 'zsh':
        return path.join(homeDir, '.zshrc');
      case 'bash':
        // Try .bashrc first, then .bash_profile
        const bashrc = path.join(homeDir, '.bashrc');
        const bashProfile = path.join(homeDir, '.bash_profile');
        return process.platform === 'darwin' ? bashProfile : bashrc;
      case 'fish':
        return path.join(homeDir, '.config', 'fish', 'config.fish');
      default:
        return path.join(homeDir, '.profile');
    }
  }

  /**
   * Generate aliases for a specific shell
   */
  public static generateAliases(
    shellType: ShellType,
    customAliases: Record<string, string> = {},
    prefix?: string
  ): string {
    const allAliases = { ...this.DEFAULT_ALIASES, ...customAliases };
    const aliasPrefix = prefix || '';

    let aliasScript = '';

    // Add header comment
    aliasScript += `# Project Code CLI Aliases - Generated on ${new Date().toISOString()}\n`;
    aliasScript += `# Shell: ${shellType}\n\n`;

    switch (shellType) {
      case 'zsh':
      case 'bash':
        // Bash/Zsh syntax
        for (const [alias, command] of Object.entries(allAliases)) {
          const fullAlias = aliasPrefix + alias;
          aliasScript += `alias ${fullAlias}='${command}'\n`;
        }

        // Add completion setup for zsh
        if (shellType === 'zsh') {
          aliasScript += '\n# Enable completion for Project Code\n';
          aliasScript += 'if command -v project-code >/dev/null 2>&1; then\n';
          aliasScript += '  eval "$(project-code --completion-script-zsh)"\n';
          aliasScript += 'fi\n';
        }
        break;

      case 'fish':
        // Fish syntax
        for (const [alias, command] of Object.entries(allAliases)) {
          const fullAlias = aliasPrefix + alias;
          aliasScript += `alias ${fullAlias} '${command}'\n`;
        }

        // Add completion setup for fish
        aliasScript += '\n# Enable completion for Project Code\n';
        aliasScript += 'if command -v project-code >/dev/null 2>&1\n';
        aliasScript += '  project-code --completion-script-fish | source\n';
        aliasScript += 'end\n';
        break;
    }

    // Add utility functions
    aliasScript += this.generateUtilityFunctions(shellType);

    return aliasScript;
  }

  /**
   * Install aliases to shell RC file
   */
  public static async installAliases(
    shellConfig: ShellConfig,
    customAliases: Record<string, string> = {}
  ): Promise<void> {
    if (!shellConfig.aliases.enabled) {
      logger.info('Aliases disabled in configuration');
      return;
    }

    const rcFile = shellConfig.rcFile;
    const aliasScript = this.generateAliases(
      shellConfig.type,
      { ...customAliases, ...shellConfig.aliases.custom },
      shellConfig.aliases.prefix
    );

    try {
      // Ensure the RC file directory exists
      await fs.mkdir(path.dirname(rcFile), { recursive: true });

      // Check if aliases are already installed
      const existingContent = await this.readFileOrEmpty(rcFile);
      const aliasMarker = '# Project Code CLI Aliases';

      if (existingContent.includes(aliasMarker)) {
        // Update existing aliases
        await this.updateExistingAliases(rcFile, existingContent, aliasScript);
        logger.info('Updated existing aliases', { rcFile });
      } else {
        // Add new aliases
        await this.addNewAliases(rcFile, existingContent, aliasScript);
        logger.info('Installed new aliases', { rcFile });
      }

      // Set appropriate permissions
      await fs.chmod(rcFile, 0o644);

      logger.info('Aliases installation completed', {
        shell: shellConfig.type,
        rcFile,
        aliasCount: Object.keys({ ...this.DEFAULT_ALIASES, ...customAliases }).length
      });

    } catch (error) {
      logger.error('Failed to install aliases', { error, rcFile });
      throw error;
    }
  }

  /**
   * Uninstall aliases from shell RC file
   */
  public static async uninstallAliases(rcFile: string): Promise<void> {
    try {
      const content = await this.readFileOrEmpty(rcFile);
      const aliasMarker = '# Project Code CLI Aliases';

      if (!content.includes(aliasMarker)) {
        logger.info('No aliases found to uninstall', { rcFile });
        return;
      }

      // Remove alias section
      const lines = content.split('\n');
      const startIndex = lines.findIndex(line => line.includes(aliasMarker));

      if (startIndex === -1) {
        return;
      }

      // Find the end of alias section (next section or end of file)
      let endIndex = lines.length;
      for (let i = startIndex + 1; i < lines.length; i++) {
        if (lines[i].startsWith('# ') && !lines[i].includes('Project Code')) {
          endIndex = i;
          break;
        }
      }

      // Remove alias section
      const newContent = [
        ...lines.slice(0, startIndex),
        ...lines.slice(endIndex)
      ].join('\n');

      await fs.writeFile(rcFile, newContent.trim() + '\n');

      logger.info('Aliases uninstalled successfully', { rcFile });

    } catch (error) {
      logger.error('Failed to uninstall aliases', { error, rcFile });
      throw error;
    }
  }

  /**
   * Check if aliases are installed
   */
  public static async areAliasesInstalled(rcFile: string): Promise<boolean> {
    try {
      const content = await fs.readFile(rcFile, 'utf-8');
      return content.includes('# Project Code CLI Aliases');
    } catch {
      return false;
    }
  }

  /**
   * Generate shell-specific utility functions
   */
  private static generateUtilityFunctions(shellType: ShellType): string {
    let functions = '\n# Project Code Utility Functions\n';

    switch (shellType) {
      case 'zsh':
      case 'bash':
        functions += `
# Quick project setup
pc_setup() {
  if [ -z "$1" ]; then
    echo "Usage: pc_setup <project-name>"
    return 1
  fi

  mkdir -p "$1"
  cd "$1"
  project-code init
  dev
}

# Quick git commit with AI-generated message
pc_commit() {
  if git diff --cached --quiet; then
    echo "No staged changes to commit"
    return 1
  fi

  echo "Generating commit message..."
  local message=$(project-code generate-commit-message)
  git commit -m "$message"
}

# Quick project status
pc_status() {
  echo "=== Project Code Status ==="
  project-code status
}
`;
        break;

      case 'fish':
        functions += `
# Quick project setup
function pc_setup
  if test (count $argv) -eq 0
    echo "Usage: pc_setup <project-name>"
    return 1
  end

  mkdir -p $argv[1]
  cd $argv[1]
  project-code init
  dev
end

# Quick git commit with AI-generated message
function pc_commit
  if git diff --cached --quiet
    echo "No staged changes to commit"
    return 1
  end

  echo "Generating commit message..."
  set message (project-code generate-commit-message)
  git commit -m "$message"
end

# Quick project status
function pc_status
  echo "=== Project Code Status ==="
  project-code status
end
`;
        break;
    }

    return functions;
  }

  /**
   * Read file or return empty string if not exists
   */
  private static async readFileOrEmpty(filePath: string): Promise<string> {
    try {
      return await fs.readFile(filePath, 'utf-8');
    } catch (error) {
      if ((error as any).code === 'ENOENT') {
        return '';
      }
      throw error;
    }
  }

  /**
   * Update existing aliases in RC file
   */
  private static async updateExistingAliases(
    rcFile: string,
    existingContent: string,
    newAliasScript: string
  ): Promise<void> {
    const lines = existingContent.split('\n');
    const aliasMarker = '# Project Code CLI Aliases';
    const startIndex = lines.findIndex(line => line.includes(aliasMarker));

    if (startIndex === -1) {
      return;
    }

    // Find the end of alias section
    let endIndex = lines.length;
    for (let i = startIndex + 1; i < lines.length; i++) {
      if (lines[i].startsWith('# ') && !lines[i].includes('Project Code')) {
        endIndex = i;
        break;
      }
    }

    // Replace alias section
    const newContent = [
      ...lines.slice(0, startIndex),
      newAliasScript.trim(),
      ...lines.slice(endIndex)
    ].join('\n');

    await fs.writeFile(rcFile, newContent);
  }

  /**
   * Add new aliases to RC file
   */
  private static async addNewAliases(
    rcFile: string,
    existingContent: string,
    aliasScript: string
  ): Promise<void> {
    const separator = existingContent.length > 0 ? '\n\n' : '';
    const newContent = existingContent + separator + aliasScript.trim() + '\n';

    await fs.writeFile(rcFile, newContent);
  }

  /**
   * Create shell configuration from detected settings
   */
  public static createShellConfig(): ShellConfig {
    const shellType = this.detectShell();
    const rcFile = this.getShellRCPath(shellType);

    return {
      type: shellType,
      rcFile,
      aliases: {
        enabled: true,
        prefix: '',
        custom: {}
      }
    };
  }

  /**
   * Validate shell configuration
   */
  public static async validateShellConfig(config: ShellConfig): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Check if RC file directory exists
    try {
      const dir = path.dirname(config.rcFile);
      await fs.access(dir);
    } catch {
      errors.push(`RC file directory does not exist: ${path.dirname(config.rcFile)}`);
    }

    // Check if RC file is writable (or can be created)
    try {
      await this.readFileOrEmpty(config.rcFile);
      await fs.writeFile(config.rcFile + '.test', 'test');
      await fs.unlink(config.rcFile + '.test');
    } catch {
      errors.push(`RC file is not writable: ${config.rcFile}`);
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}