import React from 'react';
import toast from 'react-hot-toast';
import { useDispatch } from 'react-redux';
import Portal from 'components/Portal/index';
import Modal from 'components/Modal/index';
import { deleteSubEnvironment } from 'providers/ReduxStore/slices/collections/actions';

const DeleteSubEnvironment = ({ subEnvironment, collectionUid, onClose }) => {
  const dispatch = useDispatch();

  const handleConfirm = () => {
    dispatch(deleteSubEnvironment(subEnvironment.uid, collectionUid))
      .then(() => {
        toast.success('Sub-environment deleted');
        onClose();
      })
      .catch(() => toast.error('An error occurred while deleting the sub-environment'));
  };

  return (
    <Portal>
      <Modal
        size="sm"
        title="Delete Sub-environment"
        confirmText="Delete"
        handleConfirm={handleConfirm}
        handleCancel={onClose}
        confirmButtonColor="danger"
      >
        Are you sure you want to delete sub-environment{' '}
        <span className="font-medium">{subEnvironment.parentEnvironmentName} › {subEnvironment.name}</span>?
      </Modal>
    </Portal>
  );
};

export default DeleteSubEnvironment;
