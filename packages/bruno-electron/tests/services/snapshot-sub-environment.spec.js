let mockStoreData = {};

jest.mock('electron-store', () => {
  return jest.fn().mockImplementation((opts = {}) => {
    mockStoreData = { ...(opts.defaults || {}) };
    return {
      get store() {
        return mockStoreData;
      },
      set store(value) {
        mockStoreData = value;
      },
      get: (key, fallback) => (key in mockStoreData ? mockStoreData[key] : fallback),
      set: (key, value) => {
        mockStoreData[key] = value;
      },
      delete: (key) => {
        delete mockStoreData[key];
      }
    };
  });
});

const snapshotManager = require('../../src/services/snapshot');

const collectionPath = '/collections/my-collection';

const collectionEntry = (overrides = {}) => ({
  pathname: collectionPath,
  workspacePathname: '',
  environment: { collection: 'local', global: '' },
  selectedEnvironment: 'local',
  isOpen: true,
  isMounted: true,
  tabs: [],
  ...overrides
});

const saveCollection = (overrides) =>
  snapshotManager.saveSnapshot({
    version: '0.0.1',
    activeWorkspacePath: null,
    extras: { devTools: { open: false, activeTab: '', tabs: {} } },
    workspaces: [],
    collections: [collectionEntry(overrides)]
  });

describe('SnapshotManager — selected sub-environment', () => {
  it('keeps the selected sub-environment through a full snapshot save', () => {
    saveCollection({ selectedSubEnvironment: 'admin' });

    expect(snapshotManager.getCollection(collectionPath)).toMatchObject({
      selectedEnvironment: 'local',
      selectedSubEnvironment: 'admin'
    });
  });

  it('reads an entry saved before sub-environments existed as having none', () => {
    saveCollection({});

    expect(snapshotManager.getCollection(collectionPath).selectedSubEnvironment).toBe('');
  });

  it('records a selection change made through the environment update', async () => {
    saveCollection({ selectedSubEnvironment: 'admin' });

    await snapshotManager.update({
      type: 'COLLECTION_ENVIRONMENT',
      data: { collectionPath, selectedEnvironment: 'prod', selectedSubEnvironment: 'readonly' }
    });

    expect(snapshotManager.getCollection(collectionPath)).toMatchObject({
      selectedEnvironment: 'prod',
      selectedSubEnvironment: 'readonly'
    });
  });

  it('clears the sub-environment when an environment update carries none', async () => {
    saveCollection({ selectedSubEnvironment: 'admin' });

    await snapshotManager.update({ type: 'COLLECTION_ENVIRONMENT', data: { collectionPath, selectedEnvironment: 'dev' } });

    expect(snapshotManager.getCollection(collectionPath).selectedSubEnvironment).toBe('');
  });
});
