#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const os = require('os');

console.log('\n🚀 Project Code - Post-installation setup\n');

// Create config directory if it doesn't exist
const configDir = path.join(os.homedir(), '.project-code');
if (!fs.existsSync(configDir)) {
  fs.mkdirSync(configDir, { recursive: true });
  console.log('✅ Created config directory:', configDir);
}

// Create default settings if they don't exist
const defaultSettingsPath = path.join(configDir, 'settings.json');
if (!fs.existsSync(defaultSettingsPath)) {
  const defaultSettings = {
    ai: {
      provider: 'claude',
      model: 'sonnet',
      contextLimit: 100000,
      autoSwitch: true
    },
    workspace: {
      autoFormat: true,
      lintOnSave: true,
      testOnCommit: false
    },
    shortcuts: {
      enabled: true,
      customAliases: {}
    }
  };

  fs.writeFileSync(
    defaultSettingsPath,
    JSON.stringify(defaultSettings, null, 2)
  );
  console.log('✅ Created default settings:', defaultSettingsPath);
}

// Create example local settings
const exampleLocalPath = path.join(configDir, 'settings.local.example.json');
if (!fs.existsSync(exampleLocalPath)) {
  const exampleLocal = {
    ai: {
      model: 'opus'
    },
    shortcuts: {
      customAliases: {
        'deploy': 'npm run build && npm run deploy'
      }
    }
  };

  fs.writeFileSync(
    exampleLocalPath,
    JSON.stringify(exampleLocal, null, 2)
  );
  console.log('✅ Created example local settings:', exampleLocalPath);
}

// Create commands directory
const commandsDir = path.join(configDir, 'commands');
if (!fs.existsSync(commandsDir)) {
  fs.mkdirSync(commandsDir, { recursive: true });
  console.log('✅ Created commands directory:', commandsDir);
}

console.log('\n📝 Installation complete!');
console.log('\nNext steps:');
console.log('  1. Run: npm run build');
console.log('  2. Run: npm link');
console.log('  3. Run: project-code --help');
console.log('\nOr use the shortcut: pc --help\n');
console.log('📚 Documentation: https://projectcode.dev');
console.log('💬 Discord: https://discord.gg/projectcode\n');