/**
 * Configuration loader with three-tier system
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import * as yaml from 'js-yaml';
import { ConfigValidator } from './validator';
import { ProjectCodeConfig, GlobalConfig, LocalConfig, ProjectConfig } from '../types';

/**
 * Configuration file paths
 */
export class ConfigPaths {
  /** Global configuration directory */
  public static readonly GLOBAL_DIR = path.join(os.homedir(), '.claude');

  /** Global settings file */
  public static readonly GLOBAL_CONFIG = path.join(this.GLOBAL_DIR, 'settings.json');

  /** Local settings file */
  public static readonly LOCAL_CONFIG = path.join(this.GLOBAL_DIR, 'settings.local.json');

  /** Project config file name */
  public static readonly PROJECT_CONFIG = '.claude.json';

  /** Alternative YAML config files */
  public static readonly PROJECT_CONFIG_YAML = '.claude.yaml';
  public static readonly PROJECT_CONFIG_YML = '.claude.yml';

  /** Commands directory */
  public static readonly COMMANDS_DIR = path.join(this.GLOBAL_DIR, 'commands');

  /** Context directory */
  public static readonly CONTEXT_DIR = path.join(this.GLOBAL_DIR, 'context');
}

/**
 * Configuration loader class
 */
export class ConfigLoader {
  private static _instance: ConfigLoader;
  private _cache: Map<string, any> = new Map();

  /**
   * Get singleton instance
   */
  public static getInstance(): ConfigLoader {
    if (!this._instance) {
      this._instance = new ConfigLoader();
    }
    return this._instance;
  }

  /**
   * Load complete configuration with three-tier system
   */
  public async loadConfig(projectRoot?: string): Promise<ProjectCodeConfig> {
    const cacheKey = projectRoot || 'global';

    if (this._cache.has(cacheKey)) {
      return this._cache.get(cacheKey);
    }

    // Load configurations in order
    const globalConfig = await this.loadGlobalConfig();
    const localConfig = await this.loadLocalConfig();
    const projectConfig = projectRoot ? await this.loadProjectConfig(projectRoot) : {};

    // Merge configurations
    const mergedConfig: ProjectCodeConfig = {
      global: globalConfig,
      local: localConfig,
      project: projectConfig,
    };

    this._cache.set(cacheKey, mergedConfig);
    return mergedConfig;
  }

  /**
   * Load global configuration
   */
  public async loadGlobalConfig(): Promise<GlobalConfig> {
    try {
      await this.ensureConfigDirectory();

      const configPath = ConfigPaths.GLOBAL_CONFIG;

      if (await this.fileExists(configPath)) {
        const configData = await this.readJsonFile(configPath);
        const validation = ConfigValidator.validateGlobalConfig(configData);

        if (!validation.valid) {
          throw new Error(`Invalid global config: ${validation.errors.map(e => e.message).join(', ')}`);
        }

        return configData as GlobalConfig;
      }

      // Create default config if not exists
      const defaultConfig = ConfigValidator.getDefaultGlobalConfig();
      await this.writeJsonFile(configPath, defaultConfig);
      return defaultConfig;

    } catch (error) {
      console.warn('Failed to load global config, using defaults:', error);
      return ConfigValidator.getDefaultGlobalConfig();
    }
  }

  /**
   * Load local configuration
   */
  public async loadLocalConfig(): Promise<LocalConfig> {
    try {
      const configPath = ConfigPaths.LOCAL_CONFIG;

      if (await this.fileExists(configPath)) {
        const configData = await this.readJsonFile(configPath);
        const validation = ConfigValidator.validateLocalConfig(configData);

        if (!validation.valid) {
          throw new Error(`Invalid local config: ${validation.errors.map(e => e.message).join(', ')}`);
        }

        return configData as LocalConfig;
      }

      return ConfigValidator.getDefaultLocalConfig();

    } catch (error) {
      console.warn('Failed to load local config, using defaults:', error);
      return ConfigValidator.getDefaultLocalConfig();
    }
  }

  /**
   * Load project configuration
   */
  public async loadProjectConfig(projectRoot: string): Promise<ProjectConfig> {
    try {
      // Try different config file formats
      const configPaths = [
        path.join(projectRoot, ConfigPaths.PROJECT_CONFIG),
        path.join(projectRoot, ConfigPaths.PROJECT_CONFIG_YAML),
        path.join(projectRoot, ConfigPaths.PROJECT_CONFIG_YML),
      ];

      for (const configPath of configPaths) {
        if (await this.fileExists(configPath)) {
          let configData: any;

          if (configPath.endsWith('.json')) {
            configData = await this.readJsonFile(configPath);
          } else {
            configData = await this.readYamlFile(configPath);
          }

          const validation = ConfigValidator.validateProjectConfig(configData);

          if (!validation.valid) {
            throw new Error(`Invalid project config: ${validation.errors.map(e => e.message).join(', ')}`);
          }

          return configData as ProjectConfig;
        }
      }

      return ConfigValidator.getDefaultProjectConfig();

    } catch (error) {
      console.warn('Failed to load project config, using defaults:', error);
      return ConfigValidator.getDefaultProjectConfig();
    }
  }

  /**
   * Save global configuration
   */
  public async saveGlobalConfig(config: GlobalConfig): Promise<void> {
    const validation = ConfigValidator.validateGlobalConfig(config);

    if (!validation.valid) {
      throw new Error(`Invalid global config: ${validation.errors.map(e => e.message).join(', ')}`);
    }

    await this.ensureConfigDirectory();
    await this.writeJsonFile(ConfigPaths.GLOBAL_CONFIG, config);
    this._cache.delete('global');
  }

  /**
   * Save local configuration
   */
  public async saveLocalConfig(config: LocalConfig): Promise<void> {
    const validation = ConfigValidator.validateLocalConfig(config);

    if (!validation.valid) {
      throw new Error(`Invalid local config: ${validation.errors.map(e => e.message).join(', ')}`);
    }

    await this.ensureConfigDirectory();
    await this.writeJsonFile(ConfigPaths.LOCAL_CONFIG, config);
    this._cache.delete('global');
  }

  /**
   * Save project configuration
   */
  public async saveProjectConfig(projectRoot: string, config: ProjectConfig, format: 'json' | 'yaml' = 'json'): Promise<void> {
    const validation = ConfigValidator.validateProjectConfig(config);

    if (!validation.valid) {
      throw new Error(`Invalid project config: ${validation.errors.map(e => e.message).join(', ')}`);
    }

    const configPath = format === 'json'
      ? path.join(projectRoot, ConfigPaths.PROJECT_CONFIG)
      : path.join(projectRoot, ConfigPaths.PROJECT_CONFIG_YAML);

    if (format === 'json') {
      await this.writeJsonFile(configPath, config);
    } else {
      await this.writeYamlFile(configPath, config);
    }

    this._cache.delete(projectRoot);
  }

  /**
   * Get effective configuration for a project
   * Merges global, local, and project configs
   */
  public getEffectiveConfig(config: ProjectCodeConfig): GlobalConfig {
    let effective = { ...config.global };

    // Apply local preferences
    if (config.local.preferences) {
      effective = ConfigValidator.mergeConfigs(effective, config.local.preferences, ConfigValidator.globalConfigSchema);
    }

    // Apply project context overrides
    if (config.project.context) {
      effective.context = ConfigValidator.mergeConfigs(effective.context, config.project.context, ConfigValidator.contextConfigSchema);
    }

    return effective;
  }

  /**
   * Clear configuration cache
   */
  public clearCache(): void {
    this._cache.clear();
  }

  /**
   * Ensure configuration directory exists
   */
  private async ensureConfigDirectory(): Promise<void> {
    try {
      await fs.mkdir(ConfigPaths.GLOBAL_DIR, { recursive: true });
      await fs.mkdir(ConfigPaths.COMMANDS_DIR, { recursive: true });
      await fs.mkdir(ConfigPaths.CONTEXT_DIR, { recursive: true });
    } catch (error) {
      // Directory might already exist, ignore error
    }
  }

  /**
   * Check if file exists
   */
  private async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Read JSON file
   */
  private async readJsonFile(filePath: string): Promise<any> {
    const content = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(content);
  }

  /**
   * Read YAML file
   */
  private async readYamlFile(filePath: string): Promise<any> {
    const content = await fs.readFile(filePath, 'utf-8');
    return yaml.load(content);
  }

  /**
   * Write JSON file
   */
  private async writeJsonFile(filePath: string, data: any): Promise<void> {
    const content = JSON.stringify(data, null, 2);
    await fs.writeFile(filePath, content, 'utf-8');
  }

  /**
   * Write YAML file
   */
  private async writeYamlFile(filePath: string, data: any): Promise<void> {
    const content = yaml.dump(data, {
      indent: 2,
      lineWidth: 120,
      quotingType: '"',
      forceQuotes: false
    });
    await fs.writeFile(filePath, content, 'utf-8');
  }
}