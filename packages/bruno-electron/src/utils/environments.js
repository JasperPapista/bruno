const fs = require('fs');
const path = require('path');
const { parseEnvironment, stringifyEnvironment } = require('@usebruno/filestore');
const { writeFile, withFileLock, safeToRename } = require('./filesystem');
const { moveRequestUid } = require('../cache/requestUids');

/**
 * Rewrites the `extends` references that pointed at `oldName` before it was renamed to `newName`.
 * References are matched exactly, the way the inheritance resolver reads them, so a differently-cased
 * reference the resolver never followed is not claimed by this rename either.
 */
const renameEnvironmentExtendsReferences = async ({ environmentsDirPath, format, oldName, newName }) => {
  if (!fs.existsSync(environmentsDirPath)) {
    return;
  }

  const extension = `.${format}`;
  const fileNames = fs.readdirSync(environmentsDirPath).filter((fileName) => fileName.endsWith(extension));

  for (const fileName of fileNames) {
    const filePath = path.join(environmentsDirPath, fileName);

    try {
      await withFileLock(filePath, async () => {
        const environment = parseEnvironment(fs.readFileSync(filePath, 'utf8'), { format });

        if (environment.extends !== oldName) {
          return;
        }

        environment.extends = newName;
        environment.name = path.basename(fileName, extension);

        await writeFile(filePath, stringifyEnvironment(environment, { format }));
      });
    } catch (error) {
      console.error(`Failed to update the extends reference in ${fileName}:`, error);
    }
  }
};

/**
 * The folder holding an environment's sub-environments: `environments/<env>/`, next to `<env>.<ext>`.
 */
const subEnvironmentsDirPath = (envFilePath) =>
  path.join(path.dirname(envFilePath), path.basename(envFilePath, path.extname(envFilePath)));

/**
 * The file of sub-environment `name` of the environment at `envFilePath`. A name that would place
 * the file outside that environment's folder is refused.
 */
const resolveSubEnvironmentFilePath = (envFilePath, name, format) => {
  const dirPath = subEnvironmentsDirPath(envFilePath);
  const filePath = path.join(dirPath, `${name}.${format}`);

  if (path.dirname(path.resolve(filePath)) !== path.resolve(dirPath)) {
    throw new Error(`sub-environment: ${name} is not a valid sub-environment name`);
  }

  return filePath;
};

/**
 * The name a sub-environment's secrets are stored under in the env-secrets store. Environment names
 * cannot contain `/`, so `<parent>/<sub>` never collides with an environment's own entry.
 */
const subEnvironmentSecretsName = ({ parentEnvironmentName, name }) => `${parentEnvironmentName}/${name}`;

/**
 * Checked before an environment is renamed, so a rename that cannot carry its sub-environments
 * along fails before anything moves.
 */
const assertSubEnvironmentsCanMove = (envFilePath, newEnvFilePath) => {
  const dirPath = subEnvironmentsDirPath(envFilePath);
  const newDirPath = subEnvironmentsDirPath(newEnvFilePath);

  if (fs.existsSync(dirPath) && !safeToRename(dirPath, newDirPath)) {
    throw new Error(`environment: ${newDirPath} already exists`);
  }
};

/**
 * Moves an environment's sub-environments along with it when it is renamed, keeping their uids
 * (and so a selected sub-environment) and their secrets.
 */
const moveSubEnvironments = ({ collectionPathname, envFilePath, newEnvFilePath, environmentName, newName, secretsStore }) => {
  const dirPath = subEnvironmentsDirPath(envFilePath);
  if (!fs.existsSync(dirPath)) {
    return;
  }

  const newDirPath = subEnvironmentsDirPath(newEnvFilePath);
  fs.readdirSync(dirPath).forEach((fileName) => {
    moveRequestUid(path.join(dirPath, fileName), path.join(newDirPath, fileName));
  });
  fs.renameSync(dirPath, newDirPath);

  secretsStore.renameSubEnvironments(collectionPathname, environmentName, newName);
};

const deleteSubEnvironmentsOf = ({ collectionPathname, envFilePath, environmentName, secretsStore }) => {
  const dirPath = subEnvironmentsDirPath(envFilePath);
  if (fs.existsSync(dirPath)) {
    fs.rmSync(dirPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }

  secretsStore.deleteSubEnvironments(collectionPathname, environmentName);
};

module.exports = {
  assertSubEnvironmentsCanMove,
  deleteSubEnvironmentsOf,
  moveSubEnvironments,
  renameEnvironmentExtendsReferences,
  resolveSubEnvironmentFilePath,
  subEnvironmentsDirPath,
  subEnvironmentSecretsName
};
