import React from 'react';
import filter from 'lodash/filter';
import toast from 'react-hot-toast';
import { useDispatch } from 'react-redux';
import { IconCaretDown, IconUser } from '@tabler/icons';
import MenuDropdown from 'ui/MenuDropdown';
import { selectSubEnvironment } from 'providers/ReduxStore/slices/collections/actions';
import { findActiveSubEnvironment, findEnvironmentInCollection } from 'utils/collections';
import StyledWrapper from './StyledWrapper';

const NO_SUB_ENVIRONMENT_ID = 'none';

/**
 * Picks a sub-environment of the active collection environment. Hidden while the active
 * environment has none.
 */
const SubEnvironmentSelector = ({ collection }) => {
  const dispatch = useDispatch();

  const environment = findEnvironmentInCollection(collection, collection.activeEnvironmentUid);
  const subEnvironments = environment
    ? filter(collection.subEnvironments, (e) => e.parentEnvironmentName === environment.name)
    : [];
  const activeSubEnvironment = findActiveSubEnvironment(collection, environment);

  if (!subEnvironments.length) {
    return null;
  }

  const handleSelect = (subEnvironment) => {
    dispatch(selectSubEnvironment(subEnvironment?.uid ?? null, collection.uid))
      .then(() => {
        toast.success(subEnvironment ? `Sub-environment changed to ${subEnvironment.name}` : 'No sub-environment is active now');
      })
      .catch(() => {
        toast.error('An error occurred while selecting the sub-environment');
      });
  };

  const items = [
    {
      id: NO_SUB_ENVIRONMENT_ID,
      label: 'No sub-environment',
      onClick: () => handleSelect(null)
    },
    { id: 'divider', type: 'divider' },
    ...subEnvironments.map((subEnvironment) => ({
      id: subEnvironment.uid,
      label: subEnvironment.name,
      onClick: () => handleSelect(subEnvironment)
    }))
  ];

  return (
    <StyledWrapper>
      <MenuDropdown
        items={items}
        selectedItemId={activeSubEnvironment?.uid ?? NO_SUB_ENVIRONMENT_ID}
        placement="bottom-end"
        data-testid="sub-environment-selector"
      >
        <div
          className={`current-sub-environment flex items-center cursor-pointer ${activeSubEnvironment ? '' : 'inactive'}`}
          data-testid="sub-environment-selector-trigger"
          title={`Sub-environment of ${environment.name}`}
        >
          <IconUser size={14} strokeWidth={1.5} className="sub-env-icon" />
          <span className="sub-env-text max-w-36 truncate">
            {activeSubEnvironment ? activeSubEnvironment.name : 'No sub-environment'}
          </span>
          <IconCaretDown className="caret" size={12} strokeWidth={2} />
        </div>
      </MenuDropdown>
    </StyledWrapper>
  );
};

export default SubEnvironmentSelector;
