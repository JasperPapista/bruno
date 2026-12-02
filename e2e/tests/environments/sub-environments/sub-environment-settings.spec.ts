import fs from 'fs';
import path from 'path';
import { test, expect, Page } from '../../../playwright';
import {
  buildCommonLocators,
  createSubEnvironment,
  openCollection,
  openEnvironmentConfigTab,
  openEnvironmentInSettings,
  openSubEnvironmentInSettings,
  renameEnvironment,
  runSubEnvironmentRowAction,
  saveEnvironment,
  selectEnvironment,
  setEnvironmentVariableValue
} from '../../../pages';

const COLLECTION = 'Sub Envs';

const environmentsDir = (workspacePath: string) => path.join(workspacePath, 'collections', 'sub-envs', 'environments');
const subEnvironmentFile = (workspacePath: string, environmentName: string, subEnvironmentName: string) =>
  path.join(environmentsDir(workspacePath), environmentName, `${subEnvironmentName}.yml`);

const openLocalInSettings = async (page: Page) => {
  await openCollection(page, COLLECTION);
  await selectEnvironment(page, 'local');
  await openEnvironmentConfigTab(page);
  await openEnvironmentInSettings(page, 'local');
};

test.describe('Sub-environments in the environment settings', () => {
  test('a sub-environment shows its parent\'s rows as inherited and saves its own overrides', async ({
    pageWithUserData: page,
    workspaceFixturePath
  }) => {
    const { environment, subEnvironment } = buildCommonLocators(page);

    await openLocalInSettings(page);

    await test.step('Each environment lists its own sub-environments', async () => {
      await expect(subEnvironment.settingsListNames('local')).toHaveText(['admin', 'user-x']);
      await expect(subEnvironment.settingsListNames('prod')).toHaveText(['admin']);
      await expect(subEnvironment.settingsListNames('dev')).toHaveCount(0);
    });

    await openSubEnvironmentInSettings(page, 'local', 'admin');

    await test.step('Parent rows are inherited, overridden ones are not repeated', async () => {
      await expect(environment.inheritedVarValue('baseUrl')).toHaveText('http://localhost:3000');
      await expect(environment.inheritedVarValue('host')).toHaveText('http://localhost:8081');
      await expect(environment.inheritedVarRow('username')).toHaveCount(0);
      await expect(environment.varRowLine('username')).toHaveText('admin');
    });

    await test.step('An edited override is written to the sub-environment file only', async () => {
      await setEnvironmentVariableValue(page, 'username', 'root');
      await saveEnvironment(page);

      await expect.poll(() => fs.readFileSync(subEnvironmentFile(workspaceFixturePath, 'local', 'admin'), 'utf8')).toContain('root');
      expect(fs.readFileSync(path.join(environmentsDir(workspaceFixturePath), 'local.yml'), 'utf8')).toContain('guest');
    });
  });

  test('sub-environments can be created, duplicated, renamed and deleted', async ({
    pageWithUserData: page,
    workspaceFixturePath
  }) => {
    const { subEnvironment } = buildCommonLocators(page);
    const fileOf = (name: string) => subEnvironmentFile(workspaceFixturePath, 'local', name);

    await openLocalInSettings(page);

    await test.step('Create', async () => {
      await createSubEnvironment(page, 'local', 'readonly');
      await expect.poll(() => fs.existsSync(fileOf('readonly'))).toBe(true);
    });

    await test.step('Duplicate', async () => {
      await runSubEnvironmentRowAction(page, 'local', 'admin', 'duplicate');
      await expect(subEnvironment.settingsListItem('local', 'admin copy')).toBeVisible();
      await expect.poll(() => fs.readFileSync(fileOf('admin copy'), 'utf8')).toContain('secret1');
    });

    await test.step('Rename', async () => {
      await runSubEnvironmentRowAction(page, 'local', 'admin copy', 'rename');
      await subEnvironment.nameInput().fill('support');
      await subEnvironment.nameInput().press('Enter');

      await expect(subEnvironment.settingsListItem('local', 'support')).toBeVisible();
      await expect.poll(() => fs.existsSync(fileOf('support'))).toBe(true);
      expect(fs.existsSync(fileOf('admin copy'))).toBe(false);
    });

    await test.step('A duplicate name is refused', async () => {
      await runSubEnvironmentRowAction(page, 'local', 'support', 'rename');
      await subEnvironment.nameInput().fill('admin');
      await subEnvironment.nameInput().press('Enter');

      await expect(page.getByText('Sub-environment already exists')).toBeVisible();
      await subEnvironment.nameInput().press('Escape');
    });

    await test.step('Delete', async () => {
      await runSubEnvironmentRowAction(page, 'local', 'support', 'delete');
      await subEnvironment.deleteModal().getByRole('button', { name: 'Delete', exact: true }).click();

      await expect(subEnvironment.settingsListItem('local', 'support')).toHaveCount(0);
      expect(fs.existsSync(fileOf('support'))).toBe(false);
    });
  });

  test('renaming an environment takes its sub-environments along', async ({ pageWithUserData: page, workspaceFixturePath }) => {
    const { subEnvironment } = buildCommonLocators(page);

    await openLocalInSettings(page);
    await renameEnvironment(page, 'staging');

    await expect(subEnvironment.settingsListNames('staging')).toHaveText(['admin', 'user-x']);
    await expect.poll(() => fs.existsSync(subEnvironmentFile(workspaceFixturePath, 'staging', 'admin'))).toBe(true);
    expect(fs.existsSync(path.join(environmentsDir(workspaceFixturePath), 'local'))).toBe(false);
  });
});
