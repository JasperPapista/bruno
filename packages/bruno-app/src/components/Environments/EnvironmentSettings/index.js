import React, { useState, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { updateTabState } from 'providers/ReduxStore/slices/tabs';
import EnvironmentList from './EnvironmentList';
import StyledWrapper from './StyledWrapper';
import ExportEnvironmentModal from 'components/Environments/Common/ExportEnvironmentModal';

const EnvironmentSettings = ({ collection }) => {
  const dispatch = useDispatch();
  const [isModified, setIsModified] = useState(false);
  const environments = collection?.environments || [];

  const activeTabUid = useSelector((state) => state.tabs.activeTabUid);
  const persistedEnvUid = useSelector((state) => state.tabs.tabs.find((t) => t.uid === activeTabUid)?.tabState?.envUid);
  const persistedSubEnvUid = useSelector((state) => state.tabs.tabs.find((t) => t.uid === activeTabUid)?.tabState?.subEnvUid);

  // Remember which environment the user last viewed in this tab (via tabState) so navigating away and back preserves it.
  const selectedEnvironment = useMemo(() => {
    if (!environments.length) return null;
    return (
      environments.find((env) => env.uid === persistedEnvUid)
      || environments.find((env) => env.uid === collection?.activeEnvironmentUid)
      || environments[0]
    );
  }, [environments, persistedEnvUid, collection?.activeEnvironmentUid]);

  const setSelectedEnvironment = (env) => {
    if (!activeTabUid || !env?.uid) return;
    dispatch(updateTabState({ uid: activeTabUid, tabState: { envUid: env.uid } }));
  };

  // The open sub-environment belongs to the selected environment; one left over from another is ignored.
  const openSubEnvironment = useMemo(
    () =>
      (selectedEnvironment
        && collection?.subEnvironments?.find(
          (e) => e.uid === persistedSubEnvUid && e.parentEnvironmentName === selectedEnvironment.name
        )) || null,
    [collection?.subEnvironments, persistedSubEnvUid, selectedEnvironment]
  );

  const setOpenSubEnvironment = (subEnvironment) => {
    if (!activeTabUid) return;
    dispatch(updateTabState({ uid: activeTabUid, tabState: { subEnvUid: subEnvironment?.uid ?? null } }));
  };

  const [showExportModal, setShowExportModal] = useState(false);

  return (
    <StyledWrapper>
      <EnvironmentList
        environments={environments}
        activeEnvironmentUid={collection?.activeEnvironmentUid}
        selectedEnvironment={selectedEnvironment}
        setSelectedEnvironment={setSelectedEnvironment}
        openSubEnvironment={openSubEnvironment}
        setOpenSubEnvironment={setOpenSubEnvironment}
        isModified={isModified}
        setIsModified={setIsModified}
        collection={collection}
        setShowExportModal={setShowExportModal}
      />
      {showExportModal && (
        <ExportEnvironmentModal
          onClose={() => setShowExportModal(false)}
          environments={environments}
          environmentType="collection"
        />
      )}
    </StyledWrapper>
  );
};

export default EnvironmentSettings;
