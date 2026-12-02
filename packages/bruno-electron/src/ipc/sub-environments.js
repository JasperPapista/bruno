const fs = require('fs');
const omit = require('lodash/omit');
const { ipcMain } = require('electron');
const { parseEnvironment, stringifyEnvironment } = require('@usebruno/filestore');
const {
  createDirectory,
  generateUniqueName,
  getCollectionFormat,
  safeToRename,
  sanitizeName,
  withFileLock,
  writeFile
} = require('../utils/filesystem');
const {
  resolveSubEnvironmentFilePath,
  subEnvironmentsDirPath,
  subEnvironmentSecretsName
} = require('../utils/environments');
const { moveRequestUid } = require('../cache/requestUids');
const EnvironmentSecretsStore = require('../store/env-secrets');
const { resolveEnvironmentFilePath } = require('./collection');

const environmentSecretsStore = new EnvironmentSecretsStore();

const hasSecrets = (environment) => (environment.variables || []).some((v) => v.secret);

const storeSubEnvironmentSecrets = (collectionPathname, environmentName, subEnvironment) => {
  if (!hasSecrets(subEnvironment)) {
    return;
  }

  environmentSecretsStore.storeEnvSecrets(collectionPathname, {
    ...subEnvironment,
    name: subEnvironmentSecretsName({ parentEnvironmentName: environmentName, name: subEnvironment.name })
  });
};

/**
 * The parent environment's file, which must exist: a sub-environment never outlives its parent.
 */
const resolveExistingParentFilePath = (collectionPathname, environmentName, format) => {
  const envFilePath = resolveEnvironmentFilePath(collectionPathname, environmentName, format);
  if (!fs.existsSync(envFilePath)) {
    throw new Error(`environment: ${envFilePath} does not exist`);
  }
  return envFilePath;
};

const resolveExistingSubEnvironmentFilePath = (envFilePath, name, format) => {
  const filePath = resolveSubEnvironmentFilePath(envFilePath, name, format);
  if (!fs.existsSync(filePath)) {
    throw new Error(`sub-environment: ${filePath} does not exist`);
  }
  return filePath;
};

/**
 * Creates sub-environment `name` of `environmentName`, or a numbered variant of it when the name
 * is taken, and resolves to the name it was created under.
 */
const createSubEnvironment = async ({ collectionPathname, environmentName, name, variables = [] }) => {
  const format = getCollectionFormat(collectionPathname);
  const envFilePath = resolveExistingParentFilePath(collectionPathname, environmentName, format);

  const dirPath = subEnvironmentsDirPath(envFilePath);
  if (!fs.existsSync(dirPath)) {
    await createDirectory(dirPath);
  }

  const uniqueName = generateUniqueName(sanitizeName(name), (candidate) =>
    fs.existsSync(resolveSubEnvironmentFilePath(envFilePath, candidate, format))
  );
  const subEnvironment = { name: uniqueName, variables };

  storeSubEnvironmentSecrets(collectionPathname, environmentName, subEnvironment);
  await writeFile(
    resolveSubEnvironmentFilePath(envFilePath, uniqueName, format),
    await stringifyEnvironment(subEnvironment, { format })
  );

  return uniqueName;
};

const saveSubEnvironment = async ({ collectionPathname, environmentName, subEnvironment }) => {
  const format = getCollectionFormat(collectionPathname);
  const envFilePath = resolveExistingParentFilePath(collectionPathname, environmentName, format);
  const filePath = resolveExistingSubEnvironmentFilePath(envFilePath, subEnvironment.name, format);

  // Same read-then-write serialization as renderer:save-environment.
  await withFileLock(filePath, async () => {
    // The renderer sends the schema-validated sub-environment; an `extends` never applies to one.
    const toSave = omit(subEnvironment, 'extends');
    storeSubEnvironmentSecrets(collectionPathname, environmentName, toSave);

    const content = await stringifyEnvironment(toSave, { format });
    if (content === fs.readFileSync(filePath, 'utf8')) return;
    await writeFile(filePath, content);
  });
};

const renameSubEnvironment = async ({ collectionPathname, environmentName, name, newName }) => {
  const format = getCollectionFormat(collectionPathname);
  const envFilePath = resolveExistingParentFilePath(collectionPathname, environmentName, format);
  const filePath = resolveExistingSubEnvironmentFilePath(envFilePath, name, format);
  const newFilePath = resolveSubEnvironmentFilePath(envFilePath, newName, format);

  if (!safeToRename(filePath, newFilePath)) {
    throw new Error(`sub-environment: ${newFilePath} already exists`);
  }

  moveRequestUid(filePath, newFilePath);
  fs.renameSync(filePath, newFilePath);

  // only the yml format persists the name; bru derives it from the filename
  if (format === 'yml') {
    await withFileLock(newFilePath, async () => {
      const subEnvironment = parseEnvironment(fs.readFileSync(newFilePath, 'utf8'), { format });
      if (subEnvironment.name === newName) return;

      subEnvironment.name = newName;
      await writeFile(newFilePath, stringifyEnvironment(subEnvironment, { format }));
    });
  }

  environmentSecretsStore.renameEnvironment(
    collectionPathname,
    subEnvironmentSecretsName({ parentEnvironmentName: environmentName, name }),
    subEnvironmentSecretsName({ parentEnvironmentName: environmentName, name: newName })
  );
};

const deleteSubEnvironment = async ({ collectionPathname, environmentName, name }) => {
  const format = getCollectionFormat(collectionPathname);
  const envFilePath = resolveExistingParentFilePath(collectionPathname, environmentName, format);
  const filePath = resolveExistingSubEnvironmentFilePath(envFilePath, name, format);

  fs.unlinkSync(filePath);

  const dirPath = subEnvironmentsDirPath(envFilePath);
  if (fs.readdirSync(dirPath).length === 0) {
    fs.rmdirSync(dirPath);
  }

  environmentSecretsStore.deleteEnvironment(
    collectionPathname,
    subEnvironmentSecretsName({ parentEnvironmentName: environmentName, name })
  );
};

const registerSubEnvironmentsIpc = () => {
  ipcMain.handle('renderer:create-sub-environment', (event, collectionPathname, environmentName, name, variables) =>
    createSubEnvironment({ collectionPathname, environmentName, name, variables })
  );

  ipcMain.handle('renderer:save-sub-environment', (event, collectionPathname, environmentName, subEnvironment) =>
    saveSubEnvironment({ collectionPathname, environmentName, subEnvironment })
  );

  ipcMain.handle('renderer:rename-sub-environment', (event, collectionPathname, environmentName, name, newName) =>
    renameSubEnvironment({ collectionPathname, environmentName, name, newName })
  );

  ipcMain.handle('renderer:delete-sub-environment', (event, collectionPathname, environmentName, name) =>
    deleteSubEnvironment({ collectionPathname, environmentName, name })
  );
};

module.exports = {
  registerSubEnvironmentsIpc,
  createSubEnvironment,
  saveSubEnvironment,
  renameSubEnvironment,
  deleteSubEnvironment
};
