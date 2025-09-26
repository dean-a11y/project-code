# Changelog

All notable changes to Project Code will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2025-01-26

### Added
- Initial release of Project Code CLI
- Core CLI application with TypeScript
- Smart terminal aliases (cc, ccd, dev)
- Intelligent context management with auto-optimization
- Custom slash command framework
- Multi-agent orchestration system
- VS Code integration
- Three-tier configuration system (global, local, project)
- Command registry with auto-discovery
- Shell integration for bash/zsh/fish
- Comprehensive logging with Winston
- Token counting and optimization
- Performance monitoring
- Shell alias installation
- Post-install configuration setup

### Features
- **Commands**:
  - `cc` - Start Claude Code with context management
  - `ccd` - Claude Code Direct (skip permissions)
  - `dev` - Open VS Code with Claude integration
  - `fix-all` - Automated issue resolution
  - `add-tests` - Comprehensive test generation
  - `optimize` - Performance optimization
  - `status` - Configuration and system status
  - `config` - Configuration management
  - `alias` - Shell alias management
  - `context` - Context management utilities

### Technical Details
- Built with TypeScript and strict mode
- Node.js 18+ support
- Cross-platform compatibility (macOS, Linux, Windows WSL)
- Modular architecture with dependency injection
- Event-driven agent system
- Resource cleanup and error boundaries

[Unreleased]: https://github.com/yourusername/project-code/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/yourusername/project-code/releases/tag/v1.0.0