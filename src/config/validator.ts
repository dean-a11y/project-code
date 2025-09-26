/**
 * Configuration validation using Joi
 */

import Joi from 'joi';
import { GlobalConfig, LocalConfig, ProjectConfig, ValidationResult } from '../types';

// Schema for logging configuration
const loggingConfigSchema = Joi.object({
  level: Joi.string().valid('error', 'warn', 'info', 'debug').default('info'),
  file: Joi.boolean().default(false),
  filePath: Joi.string().optional(),
  console: Joi.boolean().default(true),
});

// Schema for context configuration
const contextConfigSchema = Joi.object({
  maxTokens: Joi.number().integer().min(1000).max(100000).default(32000),
  autoClearThreshold: Joi.number().min(0.1).max(1.0).default(0.8),
  persistence: Joi.boolean().default(true),
  contextFile: Joi.string().optional(),
});

// Schema for commands configuration
const commandsConfigSchema = Joi.object({
  skipPermissions: Joi.boolean().default(false),
  parallel: Joi.boolean().default(true),
  timeout: Joi.number().integer().min(1000).default(30000),
});

// Schema for custom command
const customCommandSchema = Joi.object({
  description: Joi.string().required(),
  command: Joi.string().required(),
  cwd: Joi.string().optional(),
  env: Joi.object().pattern(Joi.string(), Joi.string()).optional(),
  confirm: Joi.boolean().default(false),
});

// Schema for alias configuration
const aliasConfigSchema = Joi.object({
  enabled: Joi.boolean().default(true),
  prefix: Joi.string().optional(),
  custom: Joi.object().pattern(Joi.string(), Joi.string()).optional(),
});

// Schema for shell configuration
const shellConfigSchema = Joi.object({
  type: Joi.string().valid('bash', 'zsh', 'fish').default('zsh'),
  rcFile: Joi.string().required(),
  aliases: aliasConfigSchema.required(),
});

// Schema for global configuration
const globalConfigSchema = Joi.object({
  defaultModel: Joi.string().valid('opus', 'sonnet', 'auto').default('auto'),
  logging: loggingConfigSchema.required(),
  context: contextConfigSchema.required(),
  commands: commandsConfigSchema.required(),
});

// Schema for local configuration
const localConfigSchema = Joi.object({
  preferences: globalConfigSchema.optional(),
  customCommands: Joi.object().pattern(Joi.string(), customCommandSchema).optional(),
  shell: shellConfigSchema.optional(),
});

// Schema for project configuration
const projectConfigSchema = Joi.object({
  name: Joi.string().optional(),
  type: Joi.string().optional(),
  commands: Joi.object().pattern(Joi.string(), customCommandSchema).optional(),
  context: contextConfigSchema.optional(),
  scripts: Joi.object().pattern(Joi.string(), Joi.string()).optional(),
});

/**
 * Configuration validator class
 */
export class ConfigValidator {
  // Export schemas as static properties
  public static readonly globalConfigSchema = globalConfigSchema;
  public static readonly contextConfigSchema = contextConfigSchema;
  /**
   * Validate global configuration
   */
  public static validateGlobalConfig(config: any): ValidationResult {
    const { error, value: _value, warning } = globalConfigSchema.validate(config, {
      allowUnknown: false,
      abortEarly: false,
      stripUnknown: true,
    });

    return {
      valid: !error,
      errors: error ? error.details.map((detail: any) => ({
        field: detail.path.join('.'),
        message: detail.message,
        code: detail.type,
        value: detail.context?.value,
      })) : [],
      warnings: warning ? warning.details.map((detail: any) => ({
        field: detail.path.join('.'),
        message: detail.message,
        code: detail.type,
        value: detail.context?.value,
      })) : [],
    };
  }

  /**
   * Validate local configuration
   */
  public static validateLocalConfig(config: any): ValidationResult {
    const { error, value: _value, warning } = localConfigSchema.validate(config, {
      allowUnknown: false,
      abortEarly: false,
      stripUnknown: true,
    });

    return {
      valid: !error,
      errors: error ? error.details.map((detail: any) => ({
        field: detail.path.join('.'),
        message: detail.message,
        code: detail.type,
        value: detail.context?.value,
      })) : [],
      warnings: warning ? warning.details.map((detail: any) => ({
        field: detail.path.join('.'),
        message: detail.message,
        code: detail.type,
        value: detail.context?.value,
      })) : [],
    };
  }

  /**
   * Validate project configuration
   */
  public static validateProjectConfig(config: any): ValidationResult {
    const { error, value: _value, warning } = projectConfigSchema.validate(config, {
      allowUnknown: false,
      abortEarly: false,
      stripUnknown: true,
    });

    return {
      valid: !error,
      errors: error ? error.details.map((detail: any) => ({
        field: detail.path.join('.'),
        message: detail.message,
        code: detail.type,
        value: detail.context?.value,
      })) : [],
      warnings: warning ? warning.details.map((detail: any) => ({
        field: detail.path.join('.'),
        message: detail.message,
        code: detail.type,
        value: detail.context?.value,
      })) : [],
    };
  }

  /**
   * Validate custom command configuration
   */
  public static validateCustomCommand(config: any): ValidationResult {
    const { error, value: _value, warning } = customCommandSchema.validate(config, {
      allowUnknown: false,
      abortEarly: false,
      stripUnknown: true,
    });

    return {
      valid: !error,
      errors: error ? error.details.map((detail: any) => ({
        field: detail.path.join('.'),
        message: detail.message,
        code: detail.type,
        value: detail.context?.value,
      })) : [],
      warnings: warning ? warning.details.map((detail: any) => ({
        field: detail.path.join('.'),
        message: detail.message,
        code: detail.type,
        value: detail.context?.value,
      })) : [],
    };
  }

  /**
   * Get default global configuration
   */
  public static getDefaultGlobalConfig(): GlobalConfig {
    const { value } = globalConfigSchema.validate({}, { allowUnknown: false });
    return value as GlobalConfig;
  }

  /**
   * Get default local configuration
   */
  public static getDefaultLocalConfig(): LocalConfig {
    const { value } = localConfigSchema.validate({}, { allowUnknown: false });
    return value as LocalConfig;
  }

  /**
   * Get default project configuration
   */
  public static getDefaultProjectConfig(): ProjectConfig {
    const { value } = projectConfigSchema.validate({}, { allowUnknown: false });
    return value as ProjectConfig;
  }

  /**
   * Merge configurations with validation
   */
  public static mergeConfigs<T>(base: T, override: Partial<T>, schema: Joi.ObjectSchema): T {
    const merged = { ...base, ...override };
    const { value } = schema.validate(merged, {
      allowUnknown: false,
      stripUnknown: true,
    });
    return value as T;
  }
}