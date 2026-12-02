import styled from 'styled-components';

const StyledWrapper = styled.div`
  margin-left: 0.25rem;

  .current-sub-environment {
    height: 24px;
    padding: 0.25rem 0.3rem 0.25rem 0.5rem;
    line-height: 1rem;
    user-select: none;
    border-radius: ${(props) => props.theme.border.radius.base};
    background-color: ${(props) => props.theme.app.collection.toolbar.environmentSelector.bg};
    border: 1px solid ${(props) => props.theme.app.collection.toolbar.environmentSelector.border};
    transition: all 0.15s ease;

    &:hover {
      border-color: ${(props) => props.theme.app.collection.toolbar.environmentSelector.hoverBorder};
      background-color: ${(props) => props.theme.app.collection.toolbar.environmentSelector.hoverBg};
    }

    .sub-env-icon {
      margin-right: 0.25rem;
      color: ${(props) => props.theme.app.collection.toolbar.environmentSelector.icon};
    }

    .sub-env-text {
      color: ${(props) => props.theme.app.collection.toolbar.environmentSelector.text};
    }

    .caret {
      margin-left: 0.25rem;
      color: ${(props) => props.theme.app.collection.toolbar.environmentSelector.caret};
    }

    &.inactive .sub-env-text {
      color: ${(props) => props.theme.colors.text.muted};
      font-size: ${(props) => props.theme.font.size.sm};
    }
  }
`;

export default StyledWrapper;
