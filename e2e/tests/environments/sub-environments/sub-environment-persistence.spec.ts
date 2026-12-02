import path from 'path';
import { test, expect, closeElectronApp } from '../../../playwright';
import {
  buildCommonLocators,
  expectResponseContains,
  openCollection,
  openRequest,
  selectEnvironment,
  selectSubEnvironment,
  sendRequest,
  waitForCollectionMount
} from '../../../pages';
import {
  waitForReadyPage,
  waitForSnapshotCollectionEnvironment,
  waitForSnapshotCollectionSubEnvironment
} from '../../../utils';

const COLLECTION = 'Sub Envs';
const initUserDataPath = path.join(__dirname, 'init-user-data');

test.describe('Sub-environment persistence', () => {
  test('the selected sub-environment survives an app restart', async ({ launchElectronApp, createTmpDir, workspaceFixturePath }) => {
    const userDataPath = await createTmpDir('sub-env-persistence');
    const collectionPath = path.join(workspaceFixturePath, 'collections', 'sub-envs');
    const templateVars = { workspacePath: workspaceFixturePath.split(path.sep).join('/') };

    const app = await launchElectronApp({ initUserDataPath, userDataPath, templateVars });
    const page = await waitForReadyPage(app);

    await test.step('First launch: select local › admin', async () => {
      await openCollection(page, COLLECTION);
      await waitForCollectionMount(page, COLLECTION);
      await selectEnvironment(page, 'local');
      await selectSubEnvironment(page, 'admin');

      await waitForSnapshotCollectionEnvironment(userDataPath, collectionPath, 'local');
      await waitForSnapshotCollectionSubEnvironment(userDataPath, collectionPath, 'admin');
      await closeElectronApp(app);
    });

    const app2 = await launchElectronApp({ userDataPath, templateVars });
    const page2 = await waitForReadyPage(app2);
    const { environment, subEnvironment } = buildCommonLocators(page2);

    await test.step('Second launch: local › admin is still selected and used', async () => {
      await openCollection(page2, COLLECTION);
      await waitForCollectionMount(page2, COLLECTION);

      await expect(environment.currentEnvironment()).toContainText('local');
      await expect(subEnvironment.selector()).toContainText('admin');

      await openRequest(page2, COLLECTION, 'echo');
      await sendRequest(page2, 200);
      await expectResponseContains(page2, ['"baseUrl": "http://localhost:3000"', '"username": "admin"', '"password": "secret1"']);
    });

    await closeElectronApp(app2);
  });

  test('clearing the sub-environment is remembered too', async ({ launchElectronApp, createTmpDir, workspaceFixturePath }) => {
    const userDataPath = await createTmpDir('sub-env-persistence-cleared');
    const collectionPath = path.join(workspaceFixturePath, 'collections', 'sub-envs');
    const templateVars = { workspacePath: workspaceFixturePath.split(path.sep).join('/') };

    const app = await launchElectronApp({ initUserDataPath, userDataPath, templateVars });
    const page = await waitForReadyPage(app);

    await test.step('First launch: select local › admin, then clear the sub-environment', async () => {
      await openCollection(page, COLLECTION);
      await waitForCollectionMount(page, COLLECTION);
      await selectEnvironment(page, 'local');
      await selectSubEnvironment(page, 'admin');
      await waitForSnapshotCollectionSubEnvironment(userDataPath, collectionPath, 'admin');

      await selectSubEnvironment(page, 'No sub-environment');
      await waitForSnapshotCollectionSubEnvironment(userDataPath, collectionPath, '');
      await closeElectronApp(app);
    });

    const app2 = await launchElectronApp({ userDataPath, templateVars });
    const page2 = await waitForReadyPage(app2);
    const { environment, subEnvironment } = buildCommonLocators(page2);

    await test.step('Second launch: local with no sub-environment', async () => {
      await openCollection(page2, COLLECTION);
      await waitForCollectionMount(page2, COLLECTION);

      await expect(environment.currentEnvironment()).toContainText('local');
      await expect(subEnvironment.selector()).toContainText('No sub-environment');
    });

    await closeElectronApp(app2);
  });
});
