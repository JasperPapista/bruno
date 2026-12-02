import fs from 'fs';
import path from 'path';
import { test, expect } from '../../../playwright';
import {
  NO_SUB_ENVIRONMENT,
  buildCommonLocators,
  expectResponseContains,
  openCollection,
  openRequest,
  selectEnvironment,
  selectSubEnvironment,
  sendRequest
} from '../../../pages';

const COLLECTION = 'Sub Envs';

const subEnvironmentFile = (workspacePath: string, environmentName: string, subEnvironmentName: string) =>
  path.join(workspacePath, 'collections', 'sub-envs', 'environments', environmentName, `${subEnvironmentName}.yml`);

test.describe('Sub-environment selector', () => {
  test('sends the parent environment with the selected sub-environment on top', async ({ pageWithUserData: page }) => {
    const { subEnvironment } = buildCommonLocators(page);

    await openCollection(page, COLLECTION);
    await openRequest(page, COLLECTION, 'echo');

    await test.step('No sub-environment selector without an environment', async () => {
      await expect(subEnvironment.selector()).toHaveCount(0);
    });

    await test.step('local without a sub-environment uses the parent values', async () => {
      await selectEnvironment(page, 'local');
      await expect(subEnvironment.selector()).toContainText(NO_SUB_ENVIRONMENT);

      await sendRequest(page, 200);
      await expectResponseContains(page, ['"baseUrl": "http://localhost:3000"', '"username": "guest"']);
    });

    await test.step('Only local\'s own sub-environments are offered', async () => {
      await subEnvironment.selector().click();
      await expect(subEnvironment.options()).toHaveCount(3);
      await expect(subEnvironment.option(NO_SUB_ENVIRONMENT)).toBeVisible();
      await expect(subEnvironment.option('admin')).toBeVisible();
      await expect(subEnvironment.option('user-x')).toBeVisible();
      await page.keyboard.press('Escape');
    });

    await test.step('local › admin overrides the credentials and keeps the parent baseUrl', async () => {
      await selectSubEnvironment(page, 'admin');

      await sendRequest(page, 200);
      await expectResponseContains(page, [
        '"baseUrl": "http://localhost:3000"',
        '"username": "admin"',
        '"password": "secret1"'
      ]);
    });

    await test.step('Switching to prod keeps the same-named sub-environment: prod › admin', async () => {
      await selectEnvironment(page, 'prod');
      await expect(subEnvironment.selector()).toContainText('admin');

      await sendRequest(page, 200);
      await expectResponseContains(page, [
        '"baseUrl": "https://api.example.com"',
        '"username": "admin"',
        '"password": "secret2"'
      ]);
    });

    await test.step('Clearing the sub-environment falls back to the parent', async () => {
      await selectSubEnvironment(page, NO_SUB_ENVIRONMENT);

      await sendRequest(page, 200);
      await expectResponseContains(page, ['"baseUrl": "https://api.example.com"', '"password": "{{password}}"']);
    });
  });

  test('switching to an environment without a matching sub-environment resets the selection', async ({ pageWithUserData: page }) => {
    const { subEnvironment } = buildCommonLocators(page);

    await openCollection(page, COLLECTION);
    await selectEnvironment(page, 'local');
    await selectSubEnvironment(page, 'user-x');

    await selectEnvironment(page, 'prod');

    await expect(subEnvironment.selector()).toContainText(NO_SUB_ENVIRONMENT);
  });

  test('the selector follows sub-environment files as they are added and removed', async ({
    pageWithUserData: page,
    workspaceFixturePath
  }) => {
    const { subEnvironment, sidebar } = buildCommonLocators(page);

    await openCollection(page, COLLECTION);
    await selectEnvironment(page, 'dev');
    await expect(subEnvironment.selector()).toHaveCount(0);

    const qaFile = subEnvironmentFile(workspaceFixturePath, 'dev', 'qa');

    await test.step('Adding a file under environments/dev/ offers it for dev', async () => {
      fs.mkdirSync(path.dirname(qaFile), { recursive: true });
      fs.writeFileSync(qaFile, 'name: qa\nvariables:\n  - name: username\n    value: qa\n');

      await expect(subEnvironment.selector()).toBeVisible();
      await selectSubEnvironment(page, 'qa');
    });

    await test.step('Removing the selected file hides the selector again', async () => {
      fs.rmSync(qaFile);

      await expect(subEnvironment.selector()).toHaveCount(0);
    });

    await test.step('The environments folder never shows up as a request folder', async () => {
      await expect(sidebar.folder('environments')).toHaveCount(0);
    });
  });
});
