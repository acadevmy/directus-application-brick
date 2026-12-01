import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:mason/mason.dart';

const kEnvironments = ['development', 'staging', 'ci', 'production'];

/// Environments that run on SQLite in the application, with sample data.
const kLocalEnvironments = ['development', 'ci'];

/// Native dependencies of Directus pnpm must build, and the ones it skips.
const kAllowBuilds = {
  'argon2': true,
  'isolated-vm': true,
  'sharp': true,
  'sqlite3': true,
  'vue-demi': true,
  'oracledb': false,
};

void run(HookContext context) {
  final String name = context.vars['applicationName'];
  final port = context.vars['port'];
  final root = findWorkspaceRoot(Directory.current);
  if (root == null) {
    context.logger.warn('No pnpm workspace above ${Directory.current.path}: '
        'set the environment, allowBuilds and the pre-commit hook by hand (see the README).');
    return;
  }

  storeVariables(context, root, name.constantCase, port);
  allowDirectusBuilds(root);
  addPreCommit(root);
  context.logger.success('Directus ready: run `pnpm dev` in applications/${name.paramCase}.');
}

Directory? findWorkspaceRoot(Directory from) {
  for (var dir = from.absolute; dir.parent.path != dir.path; dir = dir.parent) {
    if (File('${dir.path}/pnpm-workspace.yaml').existsSync()) return dir;
  }
  return null;
}

/// Every environment gets its own secrets: a leaked staging value opens nothing else.
void storeVariables(HookContext context, Directory root, String prefix, Object? port) {
  final random = Random.secure();
  String secret(int length) {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    return String.fromCharCodes(List.generate(length, (_) => alphabet.codeUnitAt(random.nextInt(alphabet.length))));
  }

  final linked = File('${root.path}/.env.me').existsSync();
  for (final environment in kEnvironments) {
    final values = {
      'KEY': secret(32),
      'SECRET': secret(64),
      'ADMIN_EMAIL': 'admin@example.com',
      'ADMIN_PASSWORD': secret(24),
      'ADMIN_TOKEN': secret(40),
      'PORT': '$port',
      if (kLocalEnvironments.contains(environment)) ...{
        'DB_CLIENT': 'sqlite3',
        'DB_FILENAME': './database/$environment.db',
        'PUBLIC_URL': 'http://localhost:$port',
      },
    };
    if (linked) vault(root, 'pull', environment);
    final file = File('${root.path}/${environment == 'development' ? '.env' : '.env.$environment'}');
    final existing = file.existsSync() ? file.readAsStringSync() : '';
    final added = [
      for (final MapEntry(:key, :value) in values.entries)
        if (!RegExp('^${prefix}_$key=', multiLine: true).hasMatch(existing)) '${prefix}_$key=$value',
    ];
    if (added.isEmpty) continue;
    final separator = existing.isEmpty || existing.endsWith('\n') ? '' : '\n';
    file.writeAsStringSync('$existing$separator${added.join('\n')}\n');
    if (linked) vault(root, 'push', environment);
    context.logger.info('🔐 ${added.length} ${prefix}_ variables for $environment');
  }
  if (!linked) {
    context.logger.alert('The workspace is not linked to dotenv-vault: the variables are only in the local .env files. '
        'Push them with `npx dotenv-vault push <environment>` once it is.');
  }
}

void vault(Directory root, String command, String environment) {
  Process.runSync('pnpm', ['dlx', 'dotenv-vault', command, environment, '-y'], workingDirectory: root.path);
}

/// Directus builds native modules, and its isolated-vm 5 does not build on Node 24.
void allowDirectusBuilds(Directory root) {
  final file = File('${root.path}/pnpm-workspace.yaml');
  var yaml = file.readAsStringSync();
  final missing = [
    for (final MapEntry(:key, :value) in kAllowBuilds.entries)
      if (!RegExp('^  [\'"]?${RegExp.escape(key)}[\'"]?:', multiLine: true).hasMatch(yaml)) '  $key: $value',
  ];
  if (missing.isNotEmpty) {
    yaml = yaml.contains(RegExp(r'^allowBuilds:', multiLine: true))
        ? yaml.replaceFirst(RegExp(r'^allowBuilds:\n', multiLine: true), 'allowBuilds:\n${missing.join('\n')}\n')
        : '$yaml\nallowBuilds:\n${missing.join('\n')}\n';
  }
  if (!yaml.contains(RegExp(r'^overrides:', multiLine: true))) {
    yaml = '$yaml\n# Directus 11 pins isolated-vm 5, which does not build on Node 24.\noverrides:\n  isolated-vm: 6.2.0\n';
  }
  file.writeAsStringSync(yaml);
}

/// The workspace runs every application's `pre-commit` script before a commit.
void addPreCommit(Directory root) {
  final packageFile = File('${root.path}/package.json');
  final package = jsonDecode(packageFile.readAsStringSync()) as Map<String, dynamic>;
  final scripts = (package['scripts'] as Map?)?.cast<String, dynamic>() ?? <String, dynamic>{};
  if (!scripts.containsKey('pre-commit')) {
    package['scripts'] = {...scripts, 'pre-commit': 'nx run-many -t pre-commit --output-style=static'};
    packageFile.writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(package)}\n');
  }

  final hook = File('${root.path}/.husky/pre-commit');
  if (!hook.existsSync()) return;
  final source = hook.readAsStringSync();
  if (source.contains('run --if-present pre-commit')) return;
  hook.writeAsStringSync('${source.trimRight()} &&\ncorepack pnpm run --if-present pre-commit\n');
}
