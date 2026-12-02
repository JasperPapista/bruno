import { test, expect, Page } from '../../playwright';

export const NO_SUB_ENVIRONMENT = 'No sub-environment';

// The settings list nests each environment's sub-environments in a group named after it.
const settingsGroup = (page: Page, environmentName: string) =>
  page.locator(`[data-testid="collection-sub-env-list"][data-environment-name="${environmentName}"]`);

const settingsListItem = (page: Page, environmentName: string, name: string) =>
  settingsGroup(page, environmentName)
    .getByTestId('collection-sub-env-list-item')
    .filter({ has: page.getByTestId('collection-sub-env-name').getByText(name, { exact: true }) });

export const buildSubEnvironmentLocators = (page: Page) => ({
  // Environment settings tab
  settingsListItem: (environmentName: string, name: string) => settingsListItem(page, environmentName, name),
  settingsListNames: (environmentName: string) => settingsGroup(page, environmentName).getByTestId('collection-sub-env-name'),
  addButton: (environmentName: string) => settingsGroup(page, environmentName).getByTestId('add-sub-env'),
  nameInput: () => page.getByTestId('sub-env-name-input'),
  rowMenuButton: (environmentName: string, name: string) =>
    settingsListItem(page, environmentName, name).getByTestId('sub-env-row-menu-btn'),
  rowMenuItem: (action: 'rename' | 'duplicate' | 'delete') => page.getByTestId(`sub-env-row-menu-${action}`),
  deleteModal: () => page.locator('.bruno-modal').filter({ hasText: 'Delete Sub-environment' }),
  // Collection header selector
  selector: () => page.getByTestId('sub-environment-selector-trigger'),
  options: () => page.getByTestId('sub-environment-selector-dropdown').getByRole('menuitem'),
  option: (name: string) =>
    page
      .getByTestId('sub-environment-selector-dropdown')
      .getByRole('menuitem')
      .filter({ has: page.getByText(name, { exact: true }) })
});

/**
 * Pick a sub-environment of the active collection environment, or `NO_SUB_ENVIRONMENT` to clear it.
 */
export const selectSubEnvironment = async (page: Page, subEnvironmentName: string) => {
  await test.step(`Select sub-environment "${subEnvironmentName}"`, async () => {
    const subEnvironment = buildSubEnvironmentLocators(page);

    await subEnvironment.selector().click();
    await subEnvironment.option(subEnvironmentName).click();

    await expect(subEnvironment.selector()).toContainText(subEnvironmentName);
  });
};

/**
 * Open a sub-environment from the environment settings list. Its environment must be open or have
 * one of its sub-environments open, which is when its sub-environments are listed.
 */
export const openSubEnvironmentInSettings = async (page: Page, environmentName: string, subEnvironmentName: string) => {
  await test.step(`Open sub-environment "${environmentName} › ${subEnvironmentName}" in the settings tab`, async () => {
    await buildSubEnvironmentLocators(page).settingsListItem(environmentName, subEnvironmentName).click();
    await expect(page.getByTestId('env-details-title')).toHaveText(`${environmentName} › ${subEnvironmentName}`);
  });
};

/**
 * Add a sub-environment to the environment open in the settings tab; it opens once created.
 */
export const createSubEnvironment = async (page: Page, environmentName: string, subEnvironmentName: string) => {
  await test.step(`Create sub-environment "${environmentName} › ${subEnvironmentName}"`, async () => {
    const subEnvironment = buildSubEnvironmentLocators(page);

    await subEnvironment.addButton(environmentName).click();
    await subEnvironment.nameInput().fill(subEnvironmentName);
    await subEnvironment.nameInput().press('Enter');

    await expect(page.getByTestId('env-details-title')).toHaveText(`${environmentName} › ${subEnvironmentName}`);
  });
};

/**
 * Run a sub-environment row's menu action in the settings list.
 */
export const runSubEnvironmentRowAction = async (
  page: Page,
  environmentName: string,
  subEnvironmentName: string,
  action: 'rename' | 'duplicate' | 'delete'
) => {
  await test.step(`${action} sub-environment "${environmentName} › ${subEnvironmentName}"`, async () => {
    const subEnvironment = buildSubEnvironmentLocators(page);

    await subEnvironment.settingsListItem(environmentName, subEnvironmentName).hover();
    await subEnvironment.rowMenuButton(environmentName, subEnvironmentName).click();
    await subEnvironment.rowMenuItem(action).click();
  });
};
