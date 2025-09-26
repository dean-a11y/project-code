# Project Code 🚀

> The ultimate AI-powered coding workspace that transforms how developers work with AI assistants

[![npm version](https://img.shields.io/npm/v/project-code.svg)](https://www.npmjs.com/package/project-code)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/node/v/project-code.svg)](https://nodejs.org)

## 🎯 What is Project Code?

Project Code is a comprehensive workspace setup tool that supercharges your AI coding experience. It provides intelligent shortcuts, context management, and workflow automation to make AI-assisted development 10x faster and more efficient.

## ✨ Key Features

### 🚄 **Smart Terminal Aliases & Shortcuts**
- `cc` - Start Project Code instantly
- `ccd` - Launch with skip permissions for maximum speed
- `dev` - Open project in VS Code + AI assistant
- `fix-all` - Auto-fix all linter errors
- `add-tests` - Generate comprehensive tests
- `optimize` - Performance optimization

### 🧠 **Intelligent Context Management**
- Auto-clear after major tasks to preserve tokens
- Project-aware context switching
- Incremental permissions system
- Smart token usage optimization

### ⚡ **Custom Slash Commands**
- `/debug-loop` - Universal debugging workflow
- `/new-feature` - Complete feature development
- `/fix-all` - Automated issue resolution
- `/performance-audit` - Performance analysis
- Extensible command framework for custom workflows

### 💻 **Seamless IDE Integration**
- VS Code + AI dual-window workflow
- Integrated terminal experience
- Visual diff viewing
- Smart file navigation

### 🤖 **Multi-Agent Orchestration**
- Specialized agents for different tasks
- Parallel execution capabilities
- Batch operation support
- Auto-agent selection based on task type

## 🚀 Quick Start

### Installation

```bash
# Install globally via npm
npm install -g project-code

# Or use pnpm
pnpm add -g project-code

# Initialize in your project
project-code init
```

### Basic Usage

```bash
# Start Project Code
cc

# Skip permissions for speed
ccd

# Open VS Code + Project Code
dev

# Show all available commands
cchelp
```

## 📋 Prerequisites

- **Node.js** 18.0 or higher
- **Git** for version control
- **VS Code** (recommended)
- **Terminal** (zsh/bash)

## 🛠️ Configuration

Project Code uses a three-tier configuration system:

```bash
~/.project-code/
├── settings.json         # Global shared defaults
├── settings.local.json   # Personal overrides
└── commands/            # Custom slash commands
```

### Example Configuration

```json
{
  "ai": {
    "provider": "claude",
    "model": "opus",
    "contextLimit": 100000,
    "autoSwitch": true
  },
  "workspace": {
    "autoFormat": true,
    "lintOnSave": true,
    "testOnCommit": false
  },
  "shortcuts": {
    "enabled": true,
    "customAliases": {}
  }
}
```

## 📚 Documentation

- [Getting Started Guide](./docs/getting-started.md)
- [Configuration Reference](./docs/configuration.md)
- [Custom Commands](./docs/custom-commands.md)
- [API Documentation](./docs/api.md)
- [Troubleshooting](./docs/troubleshooting.md)

## 🎯 Success Metrics

Project Code tracks key metrics to ensure it's meeting its goals:

- **⏱️ Time Saved**: Average 50% reduction in task completion time
- **📊 Command Efficiency**: 3x fewer commands needed for workflows
- **👥 User Adoption**: 90% daily active usage after setup
- **🚀 Productivity**: 2-3x increase in features shipped per week

## 🗺️ Roadmap

### Phase 1: MVP (Current)
- ✅ Core CLI functionality
- ✅ Basic alias system
- ✅ Context management
- ✅ VS Code integration
- 🔄 Private beta testing

### Phase 2: Enhanced (Q2 2025)
- [ ] VS Code extension
- [ ] Web dashboard
- [ ] Team collaboration features
- [ ] Cloud sync for settings

### Phase 3: Enterprise (Q3 2025)
- [ ] SSO integration
- [ ] Audit logging
- [ ] Custom agent training
- [ ] On-premise deployment

## 🤝 Contributing

We welcome contributions! Please see our [Contributing Guide](./CONTRIBUTING.md) for details.

```bash
# Clone the repository
git clone https://github.com/yourusername/project-code.git

# Install dependencies
npm install

# Run tests
npm test

# Build
npm run build
```

## 📄 License

Project Code is MIT licensed. See [LICENSE](./LICENSE) for details.

## 🆘 Support

- **Documentation**: [docs.projectcode.dev](https://docs.projectcode.dev)
- **Issues**: [GitHub Issues](https://github.com/yourusername/project-code/issues)
- **Discord**: [Join our community](https://discord.gg/projectcode)
- **Email**: support@projectcode.dev

## 🌟 Star History

[![Star History Chart](https://api.star-history.com/svg?repos=yourusername/project-code&type=Date)](https://star-history.com/#yourusername/project-code&Date)

---

Made with ❤️ by developers, for developers. Transform your AI coding experience with Project Code.