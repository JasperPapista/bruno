const path = require('path');

const watcherHandlers = {};
const mockWatcher = {
  on: jest.fn((event, handler) => {
    watcherHandlers[event] = handler;
    return mockWatcher;
  }),
  close: jest.fn()
};

jest.mock('chokidar', () => ({
  watch: jest.fn((watchPath, options) => {
    return mockWatcher;
  })
}));

jest.mock('../utils/filesystem', () => ({
  hasRequestExtension: jest.fn(),
  isWSLPath: jest.fn(() => false),
  normalizeAndResolvePath: jest.fn((pathname) => pathname),
  sizeInMB: jest.fn(),
  getCollectionFormat: jest.fn(() => 'bru')
}));

jest.mock('@usebruno/filestore', () => ({
  parseEnvironment: jest.fn(),
  parseRequest: jest.fn(),
  parseRequestViaWorker: jest.fn(),
  parseCollection: jest.fn(),
  parseFolder: jest.fn()
}), { virtual: true });

jest.mock('@usebruno/common/utils', () => ({
  parseValueByDataType: jest.fn()
}), { virtual: true });

jest.mock('../utils/common', () => ({
  uuid: jest.fn(() => 'uuid')
}));

jest.mock('../cache/requestUids', () => ({
  getRequestUid: jest.fn((pathname) => `uid:${pathname}`)
}));

jest.mock('../utils/encryption', () => ({
  decryptStringSafe: jest.fn()
}));

const mockGetEnvSecrets = jest.fn(() => []);
jest.mock('../store/env-secrets', () => jest.fn().mockImplementation(() => ({
  getEnvSecrets: (...args) => mockGetEnvSecrets(...args)
})));

jest.mock('../services/snapshot', () => ({
  getCollection: jest.fn()
}));

jest.mock('../utils/collection', () => ({
  parseFileMeta: jest.fn(),
  hydrateRequestWithUuid: jest.fn()
}));

jest.mock('../utils/parse', () => ({
  parseLargeRequestWithRedaction: jest.fn()
}));

jest.mock('../utils/transformBrunoConfig', () => ({
  transformBrunoConfigAfterRead: jest.fn()
}));

jest.mock('./dotenv-watcher', () => ({
  addCollectionWatcher: jest.fn(),
  removeCollectionWatcher: jest.fn()
}));

const fs = require('fs');
const os = require('os');
const { parseEnvironment, parseRequest } = require('@usebruno/filestore');
const { decryptStringSafe } = require('../utils/encryption');
const { getBrunoConfig } = require('../store/bruno-config');
const collectionWatcher = require('./collection-watcher');

describe('CollectionWatcher', () => {
  afterEach(() => {
    collectionWatcher.closeAllWatchers();
    Object.keys(watcherHandlers).forEach((event) => delete watcherHandlers[event]);
    jest.clearAllMocks();
  });

  it('honors configured ignore paths during the initial scan', () => {
    const watchPath = path.join('tmp', 'collection');
    const collectionUid = 'collection-uid';
    const brunoConfig = { ignore: ['ignored'] };
    const win = { webContents: { send: jest.fn() } };

    collectionWatcher.addWatcher(win, watchPath, collectionUid, brunoConfig);

    expect(getBrunoConfig(collectionUid)).toEqual(brunoConfig);

    const ignored = require('chokidar').watch.mock.calls[0][1].ignored;
    const ignoredDir = path.join(watchPath, 'ignored', 'somefile.yml');
    const visibleDir = path.join(watchPath, 'visible', 'somefile.yml');
    const gitDir = path.join(watchPath, '.git', 'config');
    const nodeModulesDir = path.join(watchPath, 'node_modules', 'package', 'index.js');

    expect(ignored(ignoredDir)).toBe(true);
    expect(ignored(visibleDir)).toBe(false);
    expect(ignored(gitDir)).toBe(true);
    expect(ignored(nodeModulesDir)).toBe(true);
  });
});

describe('CollectionWatcher — sub-environments', () => {
  let collectionPath;
  let win;

  const writeFile = (...segments) => {
    const filePath = path.join(collectionPath, ...segments);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, '');
    return filePath;
  };

  const treeUpdates = () =>
    win.webContents.send.mock.calls.filter(([channel]) => channel === 'main:collection-tree-updated');

  beforeEach(() => {
    collectionPath = fs.mkdtempSync(path.join(os.tmpdir(), 'bruno-sub-env-'));
    win = { webContents: { send: jest.fn() } };
    collectionWatcher.addWatcher(win, collectionPath, 'collection-uid', {});
  });

  afterEach(() => {
    collectionWatcher.closeAllWatchers();
    Object.keys(watcherHandlers).forEach((event) => delete watcherHandlers[event]);
    fs.rmSync(collectionPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    jest.clearAllMocks();
  });

  it('sends an added sub-environment with its parent, named after its file and without extends', async () => {
    const pathname = writeFile('environments', 'local', 'admin.bru');
    parseEnvironment.mockReturnValue({
      name: 'stale',
      extends: 'prod',
      variables: [{ name: 'username', value: 'admin', enabled: true, secret: false }]
    });

    await watcherHandlers.add(pathname);

    expect(treeUpdates()).toHaveLength(1);
    const [, type, file] = treeUpdates()[0];
    expect(type).toBe('addSubEnvironmentFile');
    expect(file.meta).toMatchObject({ collectionUid: 'collection-uid', pathname });
    expect(file.data).toMatchObject({ uid: `uid:${pathname}`, name: 'admin', parentEnvironmentName: 'local' });
    expect(file.data).not.toHaveProperty('extends');
  });

  it('reads a sub-environment\'s secrets under <parent>/<sub>', async () => {
    const pathname = writeFile('environments', 'local', 'admin.bru');
    parseEnvironment.mockReturnValue({
      variables: [{ name: 'password', value: '', enabled: true, secret: true }]
    });
    mockGetEnvSecrets.mockReturnValue([{ name: 'password', value: 'encrypted' }]);
    decryptStringSafe.mockReturnValue({ value: 'secret1' });
    require('@usebruno/common/utils').parseValueByDataType.mockImplementation((value) => value);

    await watcherHandlers.add(pathname);

    expect(mockGetEnvSecrets).toHaveBeenCalledWith(collectionPath, { name: 'local/admin' });
    const [, , file] = treeUpdates()[0];
    expect(file.data.variables[0].value).toBe('secret1');
  });

  it('sends a changed sub-environment through the same add event', async () => {
    const pathname = writeFile('environments', 'local', 'admin.bru');
    parseEnvironment.mockReturnValue({ variables: [] });

    await watcherHandlers.change(pathname);

    expect(treeUpdates().map(([, type]) => type)).toEqual(['addSubEnvironmentFile']);
  });

  it('sends a removed sub-environment', async () => {
    const pathname = path.join(collectionPath, 'environments', 'local', 'admin.bru');

    await watcherHandlers.unlink(pathname);

    expect(treeUpdates()).toHaveLength(1);
    const [, type, file] = treeUpdates()[0];
    expect(type).toBe('unlinkSubEnvironmentFile');
    expect(file.data).toEqual({ uid: `uid:${pathname}`, name: 'admin', parentEnvironmentName: 'local' });
  });

  it('ignores files nested deeper than one folder under environments/', async () => {
    const pathname = writeFile('environments', 'local', 'nested', 'extra.bru');

    await watcherHandlers.add(pathname);

    expect(parseEnvironment).not.toHaveBeenCalled();
    expect(parseRequest).not.toHaveBeenCalled();
    expect(treeUpdates()).toEqual([]);
  });

  it('does not add a sidebar folder for a sub-environment folder', async () => {
    fs.mkdirSync(path.join(collectionPath, 'environments', 'local'), { recursive: true });

    await watcherHandlers.addDir(path.join(collectionPath, 'environments', 'local'));
    await watcherHandlers.unlinkDir(path.join(collectionPath, 'environments', 'local'));

    expect(treeUpdates()).toEqual([]);
  });
});
