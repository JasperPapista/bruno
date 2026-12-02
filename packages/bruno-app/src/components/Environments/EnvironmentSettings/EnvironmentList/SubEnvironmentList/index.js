import React, { useEffect, useRef, useState } from 'react';
import classnames from 'classnames';
import filter from 'lodash/filter';
import toast from 'react-hot-toast';
import { useDispatch } from 'react-redux';
import { IconCheck, IconCopy, IconDots, IconEdit, IconPlus, IconTrash, IconX } from '@tabler/icons';
import MenuDropdown from 'ui/MenuDropdown';
import { createSubEnvironment, renameSubEnvironment } from 'providers/ReduxStore/slices/collections/actions';
import { generateCopyName, getSubEnvironmentNameError } from 'utils/environments';
import DeleteSubEnvironment from '../../DeleteSubEnvironment';
import StyledWrapper from './StyledWrapper';

/**
 * The sub-environments of one environment in the settings list, nested under its row. The row for
 * adding one shows while the environment or one of its sub-environments is open.
 */
const SubEnvironmentList = ({ environment, collection, isEnvironmentOpen, openSubEnvironmentUid, onOpen }) => {
  const dispatch = useDispatch();
  const subEnvironments = filter(collection.subEnvironments, (e) => e.parentEnvironmentName === environment.name);

  const [isCreating, setIsCreating] = useState(false);
  const [renamingUid, setRenamingUid] = useState(null);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  // A created sub-environment reaches the list through the file watcher, so it is opened on arrival.
  const [pendingOpenName, setPendingOpenName] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!pendingOpenName) return;
    const created = subEnvironments.find((e) => e.name === pendingOpenName);
    if (created) {
      setPendingOpenName(null);
      onOpen(created);
    }
  }, [pendingOpenName, subEnvironments, onOpen]);

  const isGroupOpen = isEnvironmentOpen || subEnvironments.some((e) => e.uid === openSubEnvironmentUid);

  const startEditing = (initialName, uid = null) => {
    setIsCreating(!uid);
    setRenamingUid(uid);
    setName(initialName);
    setNameError('');
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 50);
  };

  const stopEditing = () => {
    setIsCreating(false);
    setRenamingUid(null);
    setName('');
    setNameError('');
  };

  const create = (subEnvironmentName, variables, successMessage) =>
    dispatch(createSubEnvironment(subEnvironmentName, environment.uid, collection.uid, variables))
      .then((createdName) => {
        toast.success(successMessage);
        setPendingOpenName(createdName);
        return true;
      })
      .catch(() => {
        toast.error('An error occurred while creating the sub-environment');
        return false;
      });

  const handleSave = () => {
    const error = getSubEnvironmentNameError(name, subEnvironments, renamingUid);
    if (error) {
      setNameError(error);
      return;
    }

    if (renamingUid) {
      dispatch(renameSubEnvironment(name, renamingUid, collection.uid))
        .then(() => {
          toast.success('Sub-environment renamed!');
          stopEditing();
        })
        .catch(() => toast.error('An error occurred while renaming the sub-environment'));
      return;
    }

    create(name, [], 'Sub-environment created!').then((created) => created && stopEditing());
  };

  const handleDuplicate = (subEnvironment) => {
    const copyName = generateCopyName(subEnvironment.name, subEnvironments.map((e) => e.name));
    create(copyName, subEnvironment.variables, 'Sub-environment duplicated!');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      stopEditing();
    }
  };

  const renderNameInput = () => (
    <div className="rename-container" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <input
        ref={inputRef}
        type="text"
        className="environment-name-input"
        data-testid="sub-env-name-input"
        placeholder="Sub-environment name"
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setNameError('');
        }}
        onKeyDown={handleKeyDown}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck="false"
      />
      <div className="inline-actions">
        <button className="inline-action-btn save" onClick={handleSave} onMouseDown={(e) => e.preventDefault()} title="Save">
          <IconCheck size={14} strokeWidth={2} />
        </button>
        <button className="inline-action-btn cancel" onClick={stopEditing} onMouseDown={(e) => e.preventDefault()} title="Cancel">
          <IconX size={14} strokeWidth={2} />
        </button>
      </div>
    </div>
  );

  if (!subEnvironments.length && !isGroupOpen) {
    return null;
  }

  return (
    <StyledWrapper data-testid="collection-sub-env-list" data-environment-name={environment.name}>
      {deleteTarget && (
        <DeleteSubEnvironment subEnvironment={deleteTarget} collectionUid={collection.uid} onClose={() => setDeleteTarget(null)} />
      )}

      {subEnvironments.map((subEnvironment) => (
        <div
          key={subEnvironment.uid}
          data-testid="collection-sub-env-list-item"
          aria-current={openSubEnvironmentUid === subEnvironment.uid ? 'true' : undefined}
          className={classnames('environment-item sub-environment-item', {
            active: openSubEnvironmentUid === subEnvironment.uid,
            renaming: renamingUid === subEnvironment.uid
          })}
          onClick={() => renamingUid !== subEnvironment.uid && onOpen(subEnvironment)}
          onDoubleClick={() => startEditing(subEnvironment.name, subEnvironment.uid)}
        >
          {renamingUid === subEnvironment.uid ? (
            renderNameInput()
          ) : (
            <>
              <span className="environment-name" data-testid="collection-sub-env-name">{subEnvironment.name}</span>
              <div className="environment-actions" onClick={(e) => e.stopPropagation()}>
                <MenuDropdown
                  items={[
                    { id: 'rename', label: 'Rename', leftSection: IconEdit, onClick: () => startEditing(subEnvironment.name, subEnvironment.uid) },
                    { id: 'duplicate', label: 'Duplicate', leftSection: IconCopy, onClick: () => handleDuplicate(subEnvironment) },
                    { id: 'divider', type: 'divider' },
                    { id: 'delete', label: 'Delete', leftSection: IconTrash, className: 'delete-item', onClick: () => setDeleteTarget(subEnvironment) }
                  ]}
                  placement="bottom-start"
                  appendTo={document.body}
                  data-testid="sub-env-row-menu"
                >
                  <button type="button" className="env-row-menu-btn" aria-label="More actions" data-testid="sub-env-row-menu-btn">
                    <IconDots size={16} strokeWidth={1.5} />
                  </button>
                </MenuDropdown>
              </div>
            </>
          )}
        </div>
      ))}

      {isCreating && (
        <div className="environment-item sub-environment-item creating">{renderNameInput()}</div>
      )}
      {nameError && (isCreating || renamingUid) && <div className="sub-env-name-error">{nameError}</div>}

      {isGroupOpen && !isCreating && (
        <div
          className="environment-item sub-environment-item add-sub-environment"
          data-testid="add-sub-env"
          onClick={() => startEditing('')}
        >
          <IconPlus size={12} strokeWidth={1.5} />
          <span className="environment-name">Add sub-environment</span>
        </div>
      )}
    </StyledWrapper>
  );
};

export default SubEnvironmentList;
