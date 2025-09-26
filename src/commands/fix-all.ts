/**
 * Fix-All Command - Automated issue resolution
 */

import { BaseCommand } from './base-command';
import { CommandArgs } from '../types';

export class FixAllCommand extends BaseCommand {
  public readonly name = 'fix-all';
  public readonly description = 'Fix all linter errors, warnings, and common issues automatically';
  public readonly aliases = ['fix', 'autofix'];

  public readonly options = [
    {
      flags: '-t, --types <types>',
      description: 'Comma-separated list of fix types (lint,format,deps,security,tests)',
      defaultValue: 'lint,format',
    },
    {
      flags: '--dry-run',
      description: 'Show what would be fixed without making changes',
      defaultValue: false,
    },
    {
      flags: '-f, --force',
      description: 'Apply fixes without confirmation',
      defaultValue: false,
    },
    {
      flags: '--exclude <patterns>',
      description: 'Comma-separated list of patterns to exclude',
    },
    {
      flags: '--include <patterns>',
      description: 'Comma-separated list of patterns to include only',
    }
  ];

  public async execute(args: CommandArgs): Promise<void> {
    const { types, dryRun, force, exclude, include } = args.options;

    const fixTypes = types.split(',').map((t: string) => t.trim());
    const excludePatterns = exclude ? exclude.split(',').map((p: string) => p.trim()) : [];
    const includePatterns = include ? include.split(',').map((p: string) => p.trim()) : [];

    this.showInfo(`Starting automated fixes for: ${fixTypes.join(', ')}`);

    if (dryRun) {
      this.showInfo('Running in dry-run mode - no changes will be made');
    }

    // Analyze project and detect issues
    const issues = await this.detectIssues(fixTypes, excludePatterns, includePatterns);

    if (issues.length === 0) {
      this.showSuccess('No issues found! Project is in good shape.');
      return;
    }

    this.showInfo(`Found ${issues.length} issue(s) to fix`);

    // Show what will be fixed
    this.displayIssues(issues);

    // Confirm before applying fixes (unless force flag is used)
    if (!dryRun && !force) {
      const confirmed = await this.promptConfirm('Apply these fixes?');
      if (!confirmed) {
        this.showInfo('Fix operation cancelled');
        return;
      }
    }

    // Apply fixes
    if (!dryRun) {
      await this.applyFixes(issues);
    }

    this.showSuccess(dryRun ? 'Dry-run completed' : 'All fixes applied successfully!');
  }

  /**
   * Detect issues in the project
   */
  private async detectIssues(fixTypes: string[], excludePatterns: string[], includePatterns: string[]): Promise<Issue[]> {
    const issues: Issue[] = [];

    for (const fixType of fixTypes) {
      switch (fixType) {
        case 'lint':
          issues.push(...await this.detectLintIssues(excludePatterns, includePatterns));
          break;
        case 'format':
          issues.push(...await this.detectFormatIssues(excludePatterns, includePatterns));
          break;
        case 'deps':
          issues.push(...await this.detectDependencyIssues());
          break;
        case 'security':
          issues.push(...await this.detectSecurityIssues());
          break;
        case 'tests':
          issues.push(...await this.detectTestIssues());
          break;
        default:
          this.showWarning(`Unknown fix type: ${fixType}`);
      }
    }

    return issues;
  }

  /**
   * Detect linting issues
   */
  private async detectLintIssues(excludePatterns: string[], includePatterns: string[]): Promise<Issue[]> {
    const issues: Issue[] = [];

    // Check for different linters
    const linters = [
      { command: 'eslint . --format json', name: 'ESLint', parser: this.parseEslintOutput },
      { command: 'tsc --noEmit --skipLibCheck', name: 'TypeScript', parser: this.parseTypescriptOutput },
      { command: 'cargo clippy --message-format json', name: 'Clippy', parser: this.parseClippyOutput }
    ];

    for (const linter of linters) {
      try {
        const result = await this.executeShell(linter.command);

        if (result.stdout || result.stderr) {
          const linterIssues = linter.parser(result.stdout || result.stderr || '');
          issues.push(...linterIssues.map(issue => ({
            ...issue,
            type: 'lint',
            tool: linter.name
          })));
        }
      } catch (error) {
        // Linter not available or failed
        this.logger.debug(`${linter.name} not available or failed:`, error);
      }
    }

    return this.filterIssues(issues, excludePatterns, includePatterns);
  }

  /**
   * Detect formatting issues
   */
  private async detectFormatIssues(_excludePatterns: string[], _includePatterns: string[]): Promise<Issue[]> {
    const issues: Issue[] = [];

    // Check for formatters
    const formatters = [
      { command: 'prettier --check .', name: 'Prettier' },
      { command: 'rustfmt --check src/**/*.rs', name: 'rustfmt' },
      { command: 'gofmt -d .', name: 'gofmt' }
    ];

    for (const formatter of formatters) {
      try {
        const result = await this.executeShell(formatter.command);

        if (!result.success) {
          issues.push({
            type: 'format',
            tool: formatter.name,
            severity: 'warning',
            message: `Code formatting issues detected by ${formatter.name}`,
            file: 'multiple files',
            line: 0,
            fixable: true
          });
        }
      } catch (error) {
        this.logger.debug(`${formatter.name} not available:`, error);
      }
    }

    return issues;
  }

  /**
   * Detect dependency issues
   */
  private async detectDependencyIssues(): Promise<Issue[]> {
    const issues: Issue[] = [];

    try {
      // Check for outdated packages
      const result = await this.executeShell('npm outdated --json');
      if (result.stdout) {
        const outdated = JSON.parse(result.stdout);

        for (const [pkg, info] of Object.entries(outdated as any)) {
          const depInfo = info as any;
          issues.push({
            type: 'deps',
            tool: 'npm',
            severity: 'info',
            message: `Package ${pkg} is outdated (${depInfo.current} -> ${depInfo.latest})`,
            file: 'package.json',
            line: 0,
            fixable: true
          });
        }
      }
    } catch (error) {
      this.logger.debug('Failed to check outdated packages:', error);
    }

    return issues;
  }

  /**
   * Detect security issues
   */
  private async detectSecurityIssues(): Promise<Issue[]> {
    const issues: Issue[] = [];

    try {
      // Check for security vulnerabilities
      const result = await this.executeShell('npm audit --json');
      if (result.stdout) {
        const audit = JSON.parse(result.stdout);

        if (audit.vulnerabilities) {
          for (const [pkg, vuln] of Object.entries(audit.vulnerabilities as any)) {
            const vulnInfo = vuln as any;
            issues.push({
              type: 'security',
              tool: 'npm audit',
              severity: vulnInfo.severity,
              message: `Security vulnerability in ${pkg}: ${vulnInfo.title}`,
              file: 'package.json',
              line: 0,
              fixable: vulnInfo.fixAvailable
            });
          }
        }
      }
    } catch (error) {
      this.logger.debug('Failed to run security audit:', error);
    }

    return issues;
  }

  /**
   * Detect test issues
   */
  private async detectTestIssues(): Promise<Issue[]> {
    const issues: Issue[] = [];

    try {
      // Run tests to detect failures
      const result = await this.executeShell('npm test');

      if (!result.success && result.stderr) {
        // Parse test failures (simplified)
        const failurePattern = /FAIL|ERROR|Failed/gi;
        if (failurePattern.test(result.stderr)) {
          issues.push({
            type: 'tests',
            tool: 'test runner',
            severity: 'error',
            message: 'Test failures detected',
            file: 'test files',
            line: 0,
            fixable: false
          });
        }
      }
    } catch (error) {
      this.logger.debug('Failed to run tests:', error);
    }

    return issues;
  }

  /**
   * Apply fixes for detected issues
   */
  private async applyFixes(issues: Issue[]): Promise<void> {
    const fixableIssues = issues.filter(issue => issue.fixable);

    this.showInfo(`Applying fixes for ${fixableIssues.length} fixable issues...`);

    const fixCommands: Record<string, string[]> = {
      'ESLint': ['eslint . --fix'],
      'Prettier': ['prettier --write .'],
      'rustfmt': ['rustfmt src/**/*.rs'],
      'gofmt': ['gofmt -w .'],
      'npm': ['npm update', 'npm audit fix']
    };

    const appliedFixes = new Set<string>();

    for (const issue of fixableIssues) {
      if (issue.tool && fixCommands[issue.tool] && !appliedFixes.has(issue.tool)) {
        for (const command of fixCommands[issue.tool]) {
          try {
            this.showInfo(`Running: ${command}`);
            const result = await this.executeShell(command);

            if (result.success) {
              this.showSuccess(`✓ Fixed issues with ${issue.tool}`);
            } else {
              this.showWarning(`⚠ Partial fix with ${issue.tool}: ${result.stderr}`);
            }
          } catch (error) {
            this.showError(`✗ Failed to apply fix with ${issue.tool}: ${(error as Error).message}`);
          }
        }

        appliedFixes.add(issue.tool);
      }
    }
  }

  /**
   * Display detected issues
   */
  private displayIssues(issues: Issue[]): void {
    const groupedIssues = issues.reduce((acc, issue) => {
      if (!acc[issue.type]) {
        acc[issue.type] = [];
      }
      acc[issue.type].push(issue);
      return acc;
    }, {} as Record<string, Issue[]>);

    for (const [type, typeIssues] of Object.entries(groupedIssues)) {
      console.log(`\n${type.toUpperCase()} Issues:`);

      for (const issue of typeIssues) {
        const icon = issue.severity === 'error' ? '✗' : issue.severity === 'warning' ? '⚠' : 'ℹ';
        const fixable = issue.fixable ? '🔧' : '';
        console.log(`  ${icon} ${issue.message} ${fixable}`);

        if (issue.file && issue.file !== 'multiple files') {
          console.log(`    ${issue.file}:${issue.line}`);
        }
      }
    }
  }

  /**
   * Filter issues by exclude/include patterns
   */
  private filterIssues(issues: Issue[], excludePatterns: string[], includePatterns: string[]): Issue[] {
    return issues.filter(issue => {
      // Apply include patterns first
      if (includePatterns.length > 0) {
        const included = includePatterns.some(pattern =>
          issue.file.includes(pattern) || issue.message.includes(pattern)
        );
        if (!included) return false;
      }

      // Apply exclude patterns
      if (excludePatterns.length > 0) {
        const excluded = excludePatterns.some(pattern =>
          issue.file.includes(pattern) || issue.message.includes(pattern)
        );
        if (excluded) return false;
      }

      return true;
    });
  }

  /**
   * Parse ESLint JSON output
   */
  private parseEslintOutput(output: string): Issue[] {
    try {
      const results = JSON.parse(output);
      const issues: Issue[] = [];

      for (const result of results) {
        for (const message of result.messages || []) {
          issues.push({
            type: 'lint',
            tool: 'ESLint',
            severity: message.severity === 2 ? 'error' : 'warning',
            message: message.message,
            file: result.filePath,
            line: message.line,
            fixable: message.fix !== undefined
          });
        }
      }

      return issues;
    } catch {
      return [];
    }
  }

  /**
   * Parse TypeScript compiler output
   */
  private parseTypescriptOutput(output: string): Issue[] {
    const issues: Issue[] = [];
    const lines = output.split('\n');

    for (const line of lines) {
      const match = line.match(/^(.+)\((\d+),\d+\): (error|warning) TS\d+: (.+)$/);
      if (match) {
        issues.push({
          type: 'lint',
          tool: 'TypeScript',
          severity: match[3] as any,
          message: match[4],
          file: match[1],
          line: parseInt(match[2]),
          fixable: false
        });
      }
    }

    return issues;
  }

  /**
   * Parse Rust Clippy JSON output
   */
  private parseClippyOutput(output: string): Issue[] {
    const issues: Issue[] = [];
    const lines = output.split('\n');

    for (const line of lines) {
      try {
        const message = JSON.parse(line);
        if (message.level && message.message) {
          issues.push({
            type: 'lint',
            tool: 'Clippy',
            severity: message.level === 'error' ? 'error' : 'warning',
            message: message.message,
            file: message.spans?.[0]?.file_name || 'unknown',
            line: message.spans?.[0]?.line_start || 0,
            fixable: false
          });
        }
      } catch {
        // Skip non-JSON lines
      }
    }

    return issues;
  }
}

interface Issue {
  type: string;
  tool: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  file: string;
  line: number;
  fixable: boolean;
}