# Contributing to Project Code

First off, thank you for considering contributing to Project Code! It's people like you that make Project Code such a great tool for the developer community.

## 🤝 Code of Conduct

By participating in this project, you agree to abide by our Code of Conduct:
- Be respectful and inclusive
- Welcome newcomers and help them get started
- Focus on constructive criticism
- Accept responsibility and apologize when needed

## 🚀 Getting Started

### Prerequisites

- Node.js 18+ installed
- Git for version control
- VS Code (recommended)
- Basic TypeScript knowledge

### Development Setup

1. **Fork the repository**
   ```bash
   # Click "Fork" button on GitHub
   ```

2. **Clone your fork**
   ```bash
   git clone https://github.com/yourusername/project-code.git
   cd project-code
   ```

3. **Install dependencies**
   ```bash
   npm install
   ```

4. **Create a branch**
   ```bash
   git checkout -b feature/your-feature-name
   ```

5. **Run development mode**
   ```bash
   npm run dev
   ```

## 📝 Development Workflow

### Project Structure
```
project-code/
├── src/
│   ├── commands/      # Command implementations
│   ├── agents/        # AI agent definitions
│   ├── config/        # Configuration management
│   ├── utils/         # Utility functions
│   ├── types/         # TypeScript types
│   └── index.ts       # Main entry point
├── tests/             # Test files
├── scripts/           # Build and utility scripts
├── templates/         # File templates
└── docs/             # Documentation
```

### Coding Standards

1. **TypeScript Best Practices**
   - Use strict mode
   - Define explicit types
   - Avoid `any` type
   - Use interfaces over types when possible

2. **Code Style**
   ```typescript
   // Good
   export function processCommand(cmd: Command): Promise<Result> {
     // Implementation
   }

   // Bad
   export function processCommand(cmd: any) {
     // Implementation
   }
   ```

3. **Naming Conventions**
   - Files: `kebab-case.ts`
   - Classes: `PascalCase`
   - Functions/variables: `camelCase`
   - Constants: `UPPER_SNAKE_CASE`
   - Interfaces: `IInterfaceName` or `InterfaceName`

4. **File Organization**
   - One export per file (when reasonable)
   - Group related functionality
   - Keep files under 300 lines

### Writing Tests

All new features must include tests:

```typescript
// src/commands/__tests__/fix-all.test.ts
import { fixAll } from '../fix-all';

describe('fixAll command', () => {
  it('should fix linter errors', async () => {
    const result = await fixAll({
      workspace: '/test/path',
      options: { silent: true }
    });

    expect(result.success).toBe(true);
    expect(result.fixed).toBeGreaterThan(0);
  });

  it('should handle no errors gracefully', async () => {
    // Test implementation
  });
});
```

Run tests:
```bash
npm test                 # Run all tests
npm run test:watch      # Watch mode
npm test -- --coverage  # With coverage
```

### Documentation

Update documentation for:
- New commands → `docs/commands.md`
- Configuration changes → `docs/configuration.md`
- API changes → `docs/api.md`
- Architecture updates → `Architecture.md`

## 🎯 What to Contribute

### Good First Issues

Look for issues labeled `good first issue`:
- Documentation improvements
- Bug fixes
- Test additions
- Small feature additions

### Feature Requests

1. Check existing issues first
2. Discuss in Discord/Issues
3. Create a proposal
4. Wait for approval before implementing

### Types of Contributions

#### 1. Bug Fixes
- Write a test that reproduces the bug
- Fix the bug
- Ensure all tests pass

#### 2. New Commands
```typescript
// src/commands/new-command.ts
export interface NewCommandOptions {
  // Define options
}

export async function newCommand(options: NewCommandOptions): Promise<void> {
  // Implementation
}

// Register in src/commands/index.ts
```

#### 3. New Agents
```typescript
// src/agents/new-agent.ts
export class NewAgent implements Agent {
  name = 'new-agent';
  description = 'Agent description';

  async execute(task: Task): Promise<Result> {
    // Implementation
  }
}
```

#### 4. Documentation
- Fix typos
- Add examples
- Improve clarity
- Translate to other languages

## 📋 Pull Request Process

### Before Submitting

1. **Run all checks**
   ```bash
   npm run lint
   npm run typecheck
   npm run test
   npm run build
   ```

2. **Update documentation**
   - Add/update relevant docs
   - Update README if needed
   - Add comments for complex code

3. **Write good commit messages**
   ```
   feat: add new fix-all command

   - Fixes all linter errors automatically
   - Supports ESLint and Prettier
   - Adds --dry-run option for preview

   Closes #123
   ```

### Commit Message Format

We use conventional commits:

```
<type>(<scope>): <subject>

<body>

<footer>
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation
- `style`: Code style (formatting, etc)
- `refactor`: Code refactoring
- `test`: Test additions/changes
- `chore`: Maintenance tasks
- `perf`: Performance improvements

### PR Template

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
- [ ] Tests pass locally
- [ ] Added new tests
- [ ] Updated documentation

## Screenshots (if applicable)
Add screenshots here

## Checklist
- [ ] My code follows the style guidelines
- [ ] I've performed self-review
- [ ] I've commented complex code
- [ ] My changes generate no warnings
```

### Review Process

1. **Automated checks** run first
2. **Maintainer review** within 48 hours
3. **Address feedback** promptly
4. **Merge** when approved

## 🐛 Reporting Issues

### Bug Reports

Include:
1. **Environment** (OS, Node version, Project Code version)
2. **Steps to reproduce**
3. **Expected behavior**
4. **Actual behavior**
5. **Error messages/logs**
6. **Screenshots** (if applicable)

### Feature Requests

Include:
1. **Use case** - Why do you need this?
2. **Proposed solution**
3. **Alternatives considered**
4. **Additional context**

## 🏗️ Development Tips

### Running Locally

```bash
# Link globally for testing
npm link

# Now you can use 'project-code' command
project-code --help

# Unlink when done
npm unlink
```

### Debugging

```typescript
// Use debug module
import debug from 'debug';
const log = debug('project-code:command');

log('Processing command: %s', cmdName);
```

Enable debug output:
```bash
DEBUG=project-code:* npm run dev
```

### Performance Profiling

```bash
# CPU profiling
node --inspect dist/cli.js
# Open chrome://inspect

# Memory profiling
node --heap-snapshot dist/cli.js
```

## 📚 Resources

### Documentation
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)
- [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices)
- [Conventional Commits](https://www.conventionalcommits.org/)

### Tools
- [VS Code](https://code.visualstudio.com/)
- [ESLint](https://eslint.org/)
- [Prettier](https://prettier.io/)
- [Jest](https://jestjs.io/)

## 🙏 Recognition

Contributors are recognized in:
- README.md contributors section
- GitHub contributors page
- Release notes
- Project Code website

## 📞 Getting Help

- **Discord**: [Join our community](https://discord.gg/projectcode)
- **GitHub Issues**: For bugs and features
- **Email**: contributors@projectcode.dev
- **Twitter**: [@projectcode](https://twitter.com/projectcode)

## 📄 License

By contributing, you agree that your contributions will be licensed under the MIT License.

---

Thank you for contributing to Project Code! 🎉