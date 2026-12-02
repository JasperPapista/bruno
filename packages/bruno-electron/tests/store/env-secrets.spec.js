const EnvironmentSecretsStore = require('../../src/store/env-secrets');
const { decryptStringSafe } = require('../../src/utils/encryption');

describe('EnvironmentSecretsStore', () => {
  let secretsStore;
  const collectionPath = '/tmp/test-collection';

  beforeEach(() => {
    secretsStore = new EnvironmentSecretsStore();
    secretsStore.store.clear();
  });

  it('encrypts secret values before persisting them', () => {
    const environment = {
      name: 'Local',
      variables: [
        { name: 'apiToken', value: 'new', enabled: true, secret: true },
        { name: 'host', value: 'http://localhost', enabled: true, secret: false }
      ]
    };

    secretsStore.storeEnvSecrets(collectionPath, environment);

    const stored = secretsStore.getEnvSecrets(collectionPath, environment);
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe('apiToken');
    expect(stored[0].value).not.toBe('new');
    expect(typeof stored[0].value).toBe('string');
    expect(stored[0].value.length).toBeGreaterThan(0);
  });

  it('round-trips the secret value through decryptStringSafe', () => {
    const environment = {
      name: 'Local',
      variables: [{ name: 'apiToken', value: 'new', enabled: true, secret: true }]
    };

    secretsStore.storeEnvSecrets(collectionPath, environment);

    const [stored] = secretsStore.getEnvSecrets(collectionPath, environment);
    const decrypted = decryptStringSafe(stored.value);
    expect(decrypted.success).toBe(true);
    expect(decrypted.value).toBe('new');
  });

  it('overwrites the prior encrypted value when the same secret is re-stored', () => {
    const environment = {
      name: 'Local',
      variables: [{ name: 'apiToken', value: 'first', enabled: true, secret: true }]
    };
    secretsStore.storeEnvSecrets(collectionPath, environment);
    const [first] = secretsStore.getEnvSecrets(collectionPath, environment);

    environment.variables[0].value = 'second';
    secretsStore.storeEnvSecrets(collectionPath, environment);
    const after = secretsStore.getEnvSecrets(collectionPath, environment);

    expect(after).toHaveLength(1);
    expect(after[0].value).not.toBe(first.value);
    expect(decryptStringSafe(after[0].value).value).toBe('second');
  });

  describe('sub-environment secrets', () => {
    const secretFor = (name) => ({ name, variables: [{ name: 'password', value: name, enabled: true, secret: true }] });
    const namesStored = () => secretsStore.store.get('collections')[0].environments.map((e) => e.name).sort();

    beforeEach(() => {
      ['local', 'local/admin', 'local/user-x', 'localhost/admin', 'prod/admin'].forEach((name) =>
        secretsStore.storeEnvSecrets(collectionPath, secretFor(name))
      );
    });

    it('moves only the sub-environments of the renamed environment', () => {
      secretsStore.renameSubEnvironments(collectionPath, 'local', 'dev');

      expect(namesStored()).toEqual(['dev/admin', 'dev/user-x', 'local', 'localhost/admin', 'prod/admin']);
      const [moved] = secretsStore.getEnvSecrets(collectionPath, { name: 'dev/admin' });
      expect(decryptStringSafe(moved.value).value).toBe('local/admin');
    });

    it('drops only the sub-environments of the deleted environment', () => {
      secretsStore.deleteSubEnvironments(collectionPath, 'local');

      expect(namesStored()).toEqual(['local', 'localhost/admin', 'prod/admin']);
    });
  });
});
