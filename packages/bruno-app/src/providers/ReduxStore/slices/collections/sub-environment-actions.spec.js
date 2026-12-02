import {
  createSubEnvironment,
  deleteSubEnvironment,
  hydrateCollectionWithUiStateSnapshot,
  renameSubEnvironment,
  saveEnvironment
} from './actions';

const COLLECTION_PATH = '/collections/sub-envs';
// The environment schema wants real, 21-character uids.
const SUB_UID = 'sublocaladmin00000000';
const VAR_UID = 'varusername0000000000';

const buildState = () => ({
  collections: {
    collections: [
      {
        uid: 'col-1',
        pathname: COLLECTION_PATH,
        environments: [{ uid: 'env-local', name: 'local', variables: [] }],
        subEnvironments: [
          {
            uid: SUB_UID,
            name: 'admin',
            parentEnvironmentName: 'local',
            variables: [{ uid: VAR_UID, name: 'username', value: 'admin', type: 'text', enabled: true, secret: false }]
          }
        ]
      }
    ]
  }
});

// Runs thunks the way redux-thunk does and records the plain actions that reach the store.
const createDispatch = () => {
  const dispatched = [];
  const getState = buildState;
  const dispatch = (action) => {
    if (typeof action === 'function') {
      return action(dispatch, getState);
    }
    dispatched.push(action);
    return action;
  };
  return { dispatch, dispatched };
};

describe('sub-environment actions', () => {
  beforeEach(() => {
    window.ipcRenderer = { invoke: jest.fn().mockResolvedValue('admin') };
  });

  it('saves a sub-environment draft through saveEnvironment, so autosave and cmd+S cover it', async () => {
    const { dispatch, dispatched } = createDispatch();
    const variables = [{ uid: VAR_UID, name: 'username', value: 'root', type: 'text', enabled: true, secret: false }];

    await dispatch(saveEnvironment(variables, SUB_UID, 'col-1'));

    expect(window.ipcRenderer.invoke).toHaveBeenCalledWith(
      'renderer:save-sub-environment',
      COLLECTION_PATH,
      'local',
      expect.objectContaining({ uid: SUB_UID, name: 'admin', variables: [expect.objectContaining({ value: 'root' })] })
    );
    expect(dispatched).toContainEqual(
      expect.objectContaining({
        type: 'collections/saveSubEnvironment',
        payload: { variables, subEnvironmentUid: SUB_UID, collectionUid: 'col-1' }
      })
    );
  });

  it('rejects a sub-environment save with an invalid variable name', async () => {
    const { dispatch } = createDispatch();
    const variables = [{ uid: VAR_UID, name: 'user name', value: 'root', type: 'text', enabled: true, secret: false }];

    await expect(dispatch(saveEnvironment(variables, SUB_UID, 'col-1'))).rejects.toThrow();
    expect(window.ipcRenderer.invoke).not.toHaveBeenCalled();
  });

  it('still rejects a uid that is neither an environment nor a sub-environment', async () => {
    const { dispatch } = createDispatch();

    await expect(dispatch(saveEnvironment([], 'missing', 'col-1'))).rejects.toThrow('Environment not found');
  });

  it('creates a sub-environment under its environment\'s name and resolves to the created name', async () => {
    const { dispatch } = createDispatch();
    const variables = [{ name: 'username', value: 'admin' }];

    await expect(dispatch(createSubEnvironment('admin', 'env-local', 'col-1', variables))).resolves.toBe('admin');
    expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:create-sub-environment', COLLECTION_PATH, 'local', 'admin', variables);
  });

  it('renames and deletes a sub-environment by its environment and own name', async () => {
    const { dispatch } = createDispatch();

    await dispatch(renameSubEnvironment('root', SUB_UID, 'col-1'));
    await dispatch(deleteSubEnvironment(SUB_UID, 'col-1'));

    expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:rename-sub-environment', COLLECTION_PATH, 'local', 'admin', 'root');
    expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:delete-sub-environment', COLLECTION_PATH, 'local', 'admin');
  });
});

describe('restoring the sub-environment selection', () => {
  const selections = (dispatched) =>
    dispatched
      .filter((action) => ['collections/selectEnvironment', 'collections/selectSubEnvironment'].includes(action.type))
      .map(({ type, payload }) => ({ type, payload }));

  const hydrate = async (snapshot) => {
    const { dispatch, dispatched } = createDispatch();
    await dispatch(hydrateCollectionWithUiStateSnapshot({ pathname: COLLECTION_PATH, hasSnapshotEntry: true, ...snapshot }));
    return selections(dispatched);
  };

  it('selects the stored sub-environment of the restored environment', async () => {
    expect(await hydrate({ selectedEnvironment: 'local', selectedSubEnvironment: 'admin' })).toEqual([
      { type: 'collections/selectEnvironment', payload: { environmentUid: 'env-local', collectionUid: 'col-1' } },
      { type: 'collections/selectSubEnvironment', payload: { subEnvironmentUid: SUB_UID, collectionUid: 'col-1' } }
    ]);
  });

  it('selects none when the stored sub-environment no longer exists', async () => {
    const restored = await hydrate({ selectedEnvironment: 'local', selectedSubEnvironment: 'gone' });

    expect(restored[1]).toEqual({
      type: 'collections/selectSubEnvironment',
      payload: { subEnvironmentUid: null, collectionUid: 'col-1' }
    });
  });

  it('restores a snapshot saved before sub-environments existed as the environment alone', async () => {
    const restored = await hydrate({ selectedEnvironment: 'local' });

    expect(restored[1].payload.subEnvironmentUid).toBeNull();
  });
});
