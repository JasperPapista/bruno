import reducer, {
  collectionAddEnvFileEvent,
  collectionAddSubEnvFileEvent,
  collectionUnlinkSubEnvFileEvent,
  collectionLoadedFromTree,
  selectEnvironment,
  selectSubEnvironment
} from 'providers/ReduxStore/slices/collections';

const COLLECTION_UID = 'col-1';
const ENV_UID = 'env-1';

const externalSecrets = {
  type: 'my-vault',
  variables: [
    { name: 'secret', value: 'secret/data/secret' },
    { name: 'password', value: 'secret/data/password' }
  ]
};

const makeEnvironment = (overrides = {}) => ({
  uid: ENV_UID,
  name: 'test_env',
  pathname: '/coll/environments/test_env.bru',
  variables: [
    { uid: 'var-1', name: 'env_str', value: 'env_string', type: 'text', enabled: true, secret: false },
    { uid: 'var-2', name: 'env_num', value: '300', type: 'text', dataType: 'number', enabled: true, secret: false },
    { uid: 'var-3', name: 'env_bool', value: 'true', type: 'text', dataType: 'boolean', enabled: true, secret: false },
    { uid: 'var-4', name: 'env_obj', value: '{"scope":"env"}', type: 'text', dataType: 'object', enabled: true, secret: false }
  ],
  color: null,
  ...overrides
});

const makeInitialState = (environments = []) => ({
  collections: [
    {
      uid: COLLECTION_UID,
      pathname: '/coll',
      items: [],
      environments
    }
  ],
  collectionSortOrder: 'default',
  activeWorkspaceUid: null
});

describe('collectionAddEnvFileEvent', () => {
  it('keeps externalSecrets when a new environment is added', () => {
    const state = makeInitialState();

    const nextState = reducer(
      state,
      collectionAddEnvFileEvent({ environment: makeEnvironment({ externalSecrets }), collectionUid: COLLECTION_UID })
    );

    expect(nextState.collections[0].environments[0].externalSecrets).toEqual(externalSecrets);
  });

  it('keeps externalSecrets when an existing environment changes', () => {
    const state = makeInitialState([makeEnvironment()]);

    const nextState = reducer(
      state,
      collectionAddEnvFileEvent({ environment: makeEnvironment({ externalSecrets }), collectionUid: COLLECTION_UID })
    );

    expect(nextState.collections[0].environments[0].externalSecrets).toEqual(externalSecrets);
  });

  it('keeps variable dataType when a new environment is added', () => {
    const state = makeInitialState();

    const nextState = reducer(
      state,
      collectionAddEnvFileEvent({ environment: makeEnvironment(), collectionUid: COLLECTION_UID })
    );

    const variables = nextState.collections[0].environments[0].variables;
    expect(variables.find((v) => v.name === 'env_num')).toMatchObject({ value: '300', dataType: 'number' });
    expect(variables.find((v) => v.name === 'env_bool')).toMatchObject({ value: 'true', dataType: 'boolean' });
    expect(variables.find((v) => v.name === 'env_obj')).toMatchObject({ value: '{"scope":"env"}', dataType: 'object' });
    expect(variables.find((v) => v.name === 'env_str')).not.toHaveProperty('dataType');
  });

  it('keeps variable dataType when an existing environment changes', () => {
    const state = makeInitialState([makeEnvironment({ variables: [] })]);

    const nextState = reducer(
      state,
      collectionAddEnvFileEvent({ environment: makeEnvironment(), collectionUid: COLLECTION_UID })
    );

    const variables = nextState.collections[0].environments[0].variables;
    expect(variables.find((v) => v.name === 'env_num')).toMatchObject({ value: '300', dataType: 'number' });
    expect(variables.find((v) => v.name === 'env_str')).not.toHaveProperty('dataType');
  });

  it('clears externalSecrets when the block is removed from the file', () => {
    const state = makeInitialState([makeEnvironment({ externalSecrets })]);

    const nextState = reducer(
      state,
      collectionAddEnvFileEvent({ environment: makeEnvironment(), collectionUid: COLLECTION_UID })
    );

    expect(nextState.collections[0].environments[0].externalSecrets).toBeUndefined();
  });
});

describe('sub-environment events', () => {
  const makeSubEnvironment = (overrides = {}) => ({
    uid: 'sub-1',
    name: 'admin',
    parentEnvironmentName: 'local',
    variables: [{ uid: 'sub-var-1', name: 'username', value: 'admin', type: 'text', enabled: true, secret: false }],
    color: null,
    ...overrides
  });

  const fileEvent = (subEnvironment) => ({ meta: { collectionUid: COLLECTION_UID }, data: subEnvironment });

  it('loads sub-environments from the collection tree', () => {
    const nextState = reducer(
      makeInitialState(),
      collectionLoadedFromTree({ collectionUid: COLLECTION_UID, tree: { items: [], environments: [], subEnvironments: [makeSubEnvironment()] } })
    );

    expect(nextState.collections[0].subEnvironments).toEqual([makeSubEnvironment()]);
  });

  it('adds a new sub-environment, keeping the list sorted by name', () => {
    let state = reducer(makeInitialState(), collectionAddSubEnvFileEvent(fileEvent(makeSubEnvironment())));
    state = reducer(state, collectionAddSubEnvFileEvent(fileEvent(makeSubEnvironment({ uid: 'sub-0', name: 'aaa' }))));

    expect(state.collections[0].subEnvironments.map((e) => e.name)).toEqual(['aaa', 'admin']);
  });

  it('updates a reloaded sub-environment in place and keeps its row uids', () => {
    let state = reducer(makeInitialState(), collectionAddSubEnvFileEvent(fileEvent(makeSubEnvironment())));
    const reloaded = makeSubEnvironment({
      variables: [{ uid: 'fresh-uid', name: 'username', value: 'root', type: 'text', enabled: true, secret: false }]
    });

    state = reducer(state, collectionAddSubEnvFileEvent(fileEvent(reloaded)));

    expect(state.collections[0].subEnvironments).toHaveLength(1);
    expect(state.collections[0].subEnvironments[0].variables[0]).toMatchObject({ uid: 'sub-var-1', value: 'root' });
  });

  it('removes an unlinked sub-environment', () => {
    let state = reducer(makeInitialState(), collectionAddSubEnvFileEvent(fileEvent(makeSubEnvironment())));

    state = reducer(state, collectionUnlinkSubEnvFileEvent(fileEvent({ uid: 'sub-1', name: 'admin', parentEnvironmentName: 'local' })));

    expect(state.collections[0].subEnvironments).toEqual([]);
  });
});

describe('sub-environment selection', () => {
  const buildState = ({ activeEnvironmentUid = 'env-local', activeSubEnvironmentUid = null } = {}) => ({
    ...makeInitialState(),
    collections: [
      {
        uid: COLLECTION_UID,
        pathname: '/coll',
        items: [],
        activeEnvironmentUid,
        activeSubEnvironmentUid,
        environments: [
          { uid: 'env-local', name: 'local', variables: [] },
          { uid: 'env-prod', name: 'prod', variables: [] },
          { uid: 'env-dev', name: 'dev', variables: [] }
        ],
        subEnvironments: [
          { uid: 'sub-local-admin', name: 'admin', parentEnvironmentName: 'local', variables: [] },
          { uid: 'sub-local-user', name: 'user-x', parentEnvironmentName: 'local', variables: [] },
          { uid: 'sub-prod-admin', name: 'admin', parentEnvironmentName: 'prod', variables: [] }
        ]
      }
    ]
  });

  const activeOf = (state) => {
    const { activeEnvironmentUid, activeSubEnvironmentUid } = state.collections[0];
    return { activeEnvironmentUid, activeSubEnvironmentUid };
  };

  it('selects a sub-environment of the active environment', () => {
    const state = reducer(buildState(), selectSubEnvironment({ subEnvironmentUid: 'sub-local-user', collectionUid: COLLECTION_UID }));

    expect(activeOf(state).activeSubEnvironmentUid).toBe('sub-local-user');
  });

  it('refuses a sub-environment of another environment', () => {
    const state = reducer(buildState(), selectSubEnvironment({ subEnvironmentUid: 'sub-prod-admin', collectionUid: COLLECTION_UID }));

    expect(activeOf(state).activeSubEnvironmentUid).toBeNull();
  });

  it('clears the selection', () => {
    const state = reducer(
      buildState({ activeSubEnvironmentUid: 'sub-local-admin' }),
      selectSubEnvironment({ subEnvironmentUid: null, collectionUid: COLLECTION_UID })
    );

    expect(activeOf(state).activeSubEnvironmentUid).toBeNull();
  });

  it('keeps the same-named sub-environment when switching environments: local › admin becomes prod › admin', () => {
    const state = reducer(
      buildState({ activeSubEnvironmentUid: 'sub-local-admin' }),
      selectEnvironment({ environmentUid: 'env-prod', collectionUid: COLLECTION_UID })
    );

    expect(activeOf(state)).toEqual({ activeEnvironmentUid: 'env-prod', activeSubEnvironmentUid: 'sub-prod-admin' });
  });

  it('resets the sub-environment when the new environment has none of that name', () => {
    const state = reducer(
      buildState({ activeSubEnvironmentUid: 'sub-local-user' }),
      selectEnvironment({ environmentUid: 'env-prod', collectionUid: COLLECTION_UID })
    );

    expect(activeOf(state)).toEqual({ activeEnvironmentUid: 'env-prod', activeSubEnvironmentUid: null });
  });

  it('keeps the sub-environment when the same environment is selected again', () => {
    const state = reducer(
      buildState({ activeSubEnvironmentUid: 'sub-local-user' }),
      selectEnvironment({ environmentUid: 'env-local', collectionUid: COLLECTION_UID })
    );

    expect(activeOf(state).activeSubEnvironmentUid).toBe('sub-local-user');
  });

  it('clears the sub-environment with "No Environment"', () => {
    const state = reducer(
      buildState({ activeSubEnvironmentUid: 'sub-local-admin' }),
      selectEnvironment({ environmentUid: null, collectionUid: COLLECTION_UID })
    );

    expect(activeOf(state)).toEqual({ activeEnvironmentUid: null, activeSubEnvironmentUid: null });
  });

  it('clears the selection when the selected sub-environment\'s file is removed', () => {
    const state = reducer(
      buildState({ activeSubEnvironmentUid: 'sub-local-admin' }),
      collectionUnlinkSubEnvFileEvent({ meta: { collectionUid: COLLECTION_UID }, data: { uid: 'sub-local-admin' } })
    );

    expect(activeOf(state).activeSubEnvironmentUid).toBeNull();
  });
});
