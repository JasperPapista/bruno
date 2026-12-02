const fs = require('fs');
const os = require('os');
const path = require('path');

jest.mock('electron', () => ({
  ipcMain: { handle: jest.fn() },
  app: { getPath: jest.fn(() => require('os').tmpdir()) },
  dialog: {}
}));

jest.mock('./collection', () => {
  const nodePath = require('path');
  return {
    resolveEnvironmentFilePath: (collectionPathname, environmentName, format) =>
      nodePath.join(collectionPathname, 'environments', `${environmentName}.${format}`)
  };
});

const mockMoveRequestUid = jest.fn();
jest.mock('../cache/requestUids', () => ({
  moveRequestUid: (...args) => mockMoveRequestUid(...args)
}));

// An in-memory stand-in for the electron-store backed secrets store, keyed by environment name.
const mockSecrets = new Map();
jest.mock('../store/env-secrets', () =>
  jest.fn().mockImplementation(() => ({
    storeEnvSecrets: (collectionPathname, environment) => {
      mockSecrets.set(environment.name, environment.variables.filter((v) => v.secret).map((v) => ({ name: v.name, value: v.value })));
    },
    renameEnvironment: (collectionPathname, oldName, newName) => {
      if (mockSecrets.has(oldName)) {
        mockSecrets.set(newName, mockSecrets.get(oldName));
        mockSecrets.delete(oldName);
      }
    },
    deleteEnvironment: (collectionPathname, name) => mockSecrets.delete(name),
    renameSubEnvironments: (collectionPathname, oldName, newName) => {
      [...mockSecrets.keys()].filter((key) => key.startsWith(`${oldName}/`)).forEach((key) => {
        mockSecrets.set(`${newName}/${key.slice(oldName.length + 1)}`, mockSecrets.get(key));
        mockSecrets.delete(key);
      });
    },
    deleteSubEnvironments: (collectionPathname, name) => {
      [...mockSecrets.keys()].filter((key) => key.startsWith(`${name}/`)).forEach((key) => mockSecrets.delete(key));
    }
  }))
);

const { parseEnvironment } = require('@usebruno/filestore');
const EnvironmentSecretsStore = require('../store/env-secrets');
const {
  createSubEnvironment,
  saveSubEnvironment,
  renameSubEnvironment,
  deleteSubEnvironment
} = require('./sub-environments');
const { assertSubEnvironmentsCanMove, moveSubEnvironments, deleteSubEnvironmentsOf } = require('../utils/environments');

const variable = (name, value, extra = {}) => ({ uid: `uid-${name}`, name, value, type: 'text', enabled: true, secret: false, ...extra });

describe.each(['yml', 'bru'])('sub-environments in a %s collection', (format) => {
  let collectionPathname;

  const envDir = () => path.join(collectionPathname, 'environments');
  const subFile = (environmentName, name) => path.join(envDir(), environmentName, `${name}.${format}`);
  const readSub = (environmentName, name) =>
    parseEnvironment(fs.readFileSync(subFile(environmentName, name), 'utf8'), { format });

  beforeEach(() => {
    collectionPathname = fs.mkdtempSync(path.join(os.tmpdir(), 'bruno-sub-env-ipc-'));
    fs.writeFileSync(
      path.join(collectionPathname, format === 'yml' ? 'opencollection.yml' : 'bruno.json'),
      format === 'yml' ? 'opencollection: "1.0.0"\ninfo:\n  name: test\n' : '{"version":"1","name":"test","type":"collection"}'
    );
    fs.mkdirSync(envDir());
    fs.writeFileSync(path.join(envDir(), `local.${format}`), '');
    mockSecrets.clear();
    mockMoveRequestUid.mockClear();
  });

  afterEach(() => {
    fs.rmSync(collectionPathname, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  it('creates a sub-environment file in the environment\'s folder', async () => {
    const name = await createSubEnvironment({
      collectionPathname,
      environmentName: 'local',
      name: 'admin',
      variables: [variable('username', 'admin')]
    });

    expect(name).toBe('admin');
    expect(readSub('local', 'admin').variables).toEqual([
      expect.objectContaining({ name: 'username', value: 'admin', enabled: true })
    ]);
  });

  it('gives a taken name a numbered variant', async () => {
    await createSubEnvironment({ collectionPathname, environmentName: 'local', name: 'admin' });
    const name = await createSubEnvironment({ collectionPathname, environmentName: 'local', name: 'admin' });

    expect(name).not.toBe('admin');
    expect(fs.existsSync(subFile('local', name))).toBe(true);
  });

  it('refuses to create a sub-environment for an environment that does not exist', async () => {
    await expect(createSubEnvironment({ collectionPathname, environmentName: 'prod', name: 'admin' })).rejects.toThrow(
      /does not exist/
    );
  });

  it('refuses a name that would leave the environment\'s folder', async () => {
    await expect(
      saveSubEnvironment({ collectionPathname, environmentName: 'local', subEnvironment: { name: '../local', variables: [] } })
    ).rejects.toThrow(/not a valid sub-environment name/);
  });

  it('stores secret values under <environment>/<sub-environment>, never on disk', async () => {
    await createSubEnvironment({ collectionPathname, environmentName: 'local', name: 'admin' });
    await saveSubEnvironment({
      collectionPathname,
      environmentName: 'local',
      subEnvironment: { name: 'admin', variables: [variable('password', 'secret1', { secret: true })] }
    });

    expect(mockSecrets.get('local/admin')).toEqual([{ name: 'password', value: 'secret1' }]);
    expect(fs.readFileSync(subFile('local', 'admin'), 'utf8')).not.toContain('secret1');
    expect(readSub('local', 'admin').variables).toEqual([expect.objectContaining({ name: 'password', secret: true })]);
  });

  it('drops an extends from a saved sub-environment', async () => {
    await createSubEnvironment({ collectionPathname, environmentName: 'local', name: 'admin' });
    await saveSubEnvironment({
      collectionPathname,
      environmentName: 'local',
      subEnvironment: { name: 'admin', extends: 'prod', variables: [] }
    });

    expect(readSub('local', 'admin')).not.toHaveProperty('extends');
  });

  it('renames a sub-environment with its secrets and uid', async () => {
    await createSubEnvironment({
      collectionPathname,
      environmentName: 'local',
      name: 'admin',
      variables: [variable('password', 'secret1', { secret: true })]
    });

    await renameSubEnvironment({ collectionPathname, environmentName: 'local', name: 'admin', newName: 'root' });

    expect(fs.existsSync(subFile('local', 'admin'))).toBe(false);
    expect(fs.existsSync(subFile('local', 'root'))).toBe(true);
    expect(mockSecrets.has('local/admin')).toBe(false);
    expect(mockSecrets.get('local/root')).toEqual([{ name: 'password', value: 'secret1' }]);
    expect(mockMoveRequestUid).toHaveBeenCalledWith(subFile('local', 'admin'), subFile('local', 'root'));
  });

  it('deletes a sub-environment and its secrets, and the folder once empty', async () => {
    await createSubEnvironment({
      collectionPathname,
      environmentName: 'local',
      name: 'admin',
      variables: [variable('password', 'secret1', { secret: true })]
    });

    await deleteSubEnvironment({ collectionPathname, environmentName: 'local', name: 'admin' });

    expect(fs.existsSync(path.join(envDir(), 'local'))).toBe(false);
    expect(mockSecrets.has('local/admin')).toBe(false);
  });

  describe('when the parent environment changes', () => {
    const secretsStore = new EnvironmentSecretsStore();
    const envFile = (name) => path.join(envDir(), `${name}.${format}`);

    beforeEach(async () => {
      await createSubEnvironment({
        collectionPathname,
        environmentName: 'local',
        name: 'admin',
        variables: [variable('password', 'secret1', { secret: true })]
      });
    });

    it('moves the sub-environments and their secrets along with a renamed environment', () => {
      fs.renameSync(envFile('local'), envFile('dev'));
      moveSubEnvironments({
        collectionPathname,
        envFilePath: envFile('local'),
        newEnvFilePath: envFile('dev'),
        environmentName: 'local',
        newName: 'dev',
        secretsStore
      });

      expect(fs.existsSync(subFile('dev', 'admin'))).toBe(true);
      expect(fs.existsSync(path.join(envDir(), 'local'))).toBe(false);
      expect(mockSecrets.get('dev/admin')).toEqual([{ name: 'password', value: 'secret1' }]);
      expect(mockMoveRequestUid).toHaveBeenCalledWith(subFile('local', 'admin'), subFile('dev', 'admin'));
    });

    it('refuses a rename onto a name that already has a sub-environment folder', () => {
      fs.mkdirSync(path.join(envDir(), 'dev'));

      expect(() => assertSubEnvironmentsCanMove(envFile('local'), envFile('dev'))).toThrow(/already exists/);
    });

    it('deletes the sub-environments and their secrets with a deleted environment', () => {
      deleteSubEnvironmentsOf({ collectionPathname, envFilePath: envFile('local'), environmentName: 'local', secretsStore });

      expect(fs.existsSync(path.join(envDir(), 'local'))).toBe(false);
      expect(mockSecrets.has('local/admin')).toBe(false);
    });
  });
});
