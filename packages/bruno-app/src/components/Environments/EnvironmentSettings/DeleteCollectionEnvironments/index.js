import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { findCollectionByUid } from 'utils/collections';
import DeleteEnvironmentsModal from 'components/Environments/Common/DeleteEnvironmentsModal';
import { deleteEnvironment } from 'providers/ReduxStore/slices/collections/actions';

const DeleteCollectionEnvironments = ({ collectionUid, ...props }) => {
  const dispatch = useDispatch();

  const subEnvironments = useSelector((state) => findCollectionByUid(state.collections.collections, collectionUid)?.subEnvironments);
  const environmentNames = new Set((props.environments || []).map((env) => env.name));
  const subEnvironmentCount = (subEnvironments || []).filter((e) => environmentNames.has(e.parentEnvironmentName)).length;

  const onDeleteEnvironment = (env) => dispatch(deleteEnvironment(env.uid, collectionUid));

  return (
    <DeleteEnvironmentsModal
      environmentType="collection"
      onDeleteEnvironment={onDeleteEnvironment}
      subEnvironmentCount={subEnvironmentCount}
      {...props}
    />
  );
};

export default DeleteCollectionEnvironments;
