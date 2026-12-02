import styled from 'styled-components';

const StyledWrapper = styled.div`
  .sub-environment-item {
    padding-left: 24px;
  }

  .add-sub-environment {
    justify-content: flex-start;
    color: ${(props) => props.theme.colors.text.muted};
  }

  .sub-env-name-error {
    padding: 0 8px 4px 24px;
    font-size: 11px;
    color: ${(props) => props.theme.colors.text.danger};
  }
`;

export default StyledWrapper;
