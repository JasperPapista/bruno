import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import SubEnvironmentSelector from './index';

const mockDispatch = jest.fn(() => Promise.resolve());
jest.mock('react-redux', () => ({
  useDispatch: () => mockDispatch
}));

const mockSelectSubEnvironment = jest.fn((subEnvironmentUid, collectionUid) => ({ subEnvironmentUid, collectionUid }));
jest.mock('providers/ReduxStore/slices/collections/actions', () => ({
  selectSubEnvironment: (...args) => mockSelectSubEnvironment(...args)
}));

jest.mock('react-hot-toast', () => ({ success: jest.fn(), error: jest.fn() }));

const buildCollection = (overrides = {}) => ({
  uid: 'col-1',
  activeEnvironmentUid: 'env-local',
  activeSubEnvironmentUid: null,
  environments: [
    { uid: 'env-local', name: 'local', variables: [] },
    { uid: 'env-prod', name: 'prod', variables: [] },
    { uid: 'env-dev', name: 'dev', variables: [] }
  ],
  subEnvironments: [
    { uid: 'sub-local-admin', name: 'admin', parentEnvironmentName: 'local', variables: [] },
    { uid: 'sub-local-user', name: 'user-x', parentEnvironmentName: 'local', variables: [] },
    { uid: 'sub-prod-admin', name: 'admin', parentEnvironmentName: 'prod', variables: [] }
  ],
  ...overrides
});

const renderSelector = (collection) =>
  render(
    <ThemeProvider theme={themes.light}>
      <SubEnvironmentSelector collection={collection} />
    </ThemeProvider>
  );

const openMenu = async () => {
  fireEvent.click(screen.getByTestId('sub-environment-selector-trigger'));
  await screen.findByText('No sub-environment', { selector: '[role="menuitem"] *, [role="menuitem"]' });
};

describe('SubEnvironmentSelector', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders nothing when the active environment has no sub-environments', () => {
    renderSelector(buildCollection({ activeEnvironmentUid: 'env-dev' }));

    expect(screen.queryByTestId('sub-environment-selector-trigger')).not.toBeInTheDocument();
  });

  it('renders nothing when no environment is active', () => {
    renderSelector(buildCollection({ activeEnvironmentUid: null }));

    expect(screen.queryByTestId('sub-environment-selector-trigger')).not.toBeInTheDocument();
  });

  it('shows "No sub-environment" when none is selected', () => {
    renderSelector(buildCollection());

    expect(screen.getByTestId('sub-environment-selector-trigger')).toHaveTextContent('No sub-environment');
  });

  it('shows the selected sub-environment', () => {
    renderSelector(buildCollection({ activeSubEnvironmentUid: 'sub-local-admin' }));

    expect(screen.getByTestId('sub-environment-selector-trigger')).toHaveTextContent('admin');
  });

  it('ignores a selection that belongs to another environment', () => {
    renderSelector(buildCollection({ activeSubEnvironmentUid: 'sub-prod-admin' }));

    expect(screen.getByTestId('sub-environment-selector-trigger')).toHaveTextContent('No sub-environment');
  });

  it('lists only the active environment\'s sub-environments, after a "No sub-environment" option', async () => {
    renderSelector(buildCollection());
    await openMenu();

    const options = screen.getAllByRole('menuitem').map((option) => option.textContent.replace('✓', '').trim());
    expect(options).toEqual(['No sub-environment', 'admin', 'user-x']);
    expect(screen.getByTestId('sub-environment-selector-none')).toHaveAttribute('aria-current', 'true');
  });

  it('selects a sub-environment', async () => {
    renderSelector(buildCollection());
    await openMenu();

    fireEvent.click(screen.getByRole('menuitem', { name: 'user-x' }));

    await waitFor(() => expect(mockSelectSubEnvironment).toHaveBeenCalledWith('sub-local-user', 'col-1'));
    expect(mockDispatch).toHaveBeenCalledWith({ subEnvironmentUid: 'sub-local-user', collectionUid: 'col-1' });
  });

  it('clears the selection with "No sub-environment"', async () => {
    renderSelector(buildCollection({ activeSubEnvironmentUid: 'sub-local-admin' }));
    await openMenu();

    fireEvent.click(screen.getByRole('menuitem', { name: 'No sub-environment' }));

    await waitFor(() => expect(mockSelectSubEnvironment).toHaveBeenCalledWith(null, 'col-1'));
  });
});
