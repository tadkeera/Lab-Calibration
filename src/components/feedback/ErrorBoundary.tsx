import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Alert, Button } from 'antd';
import { toErrorMessage } from '@/domain/shared/errors';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Shown above the error details. */
  title: string;
  retryLabel: string;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Prevents a rendering error in one page from taking down the whole application.
 * The local database is never touched by this component.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Unhandled rendering error', error, info.componentStack);
  }

  private readonly handleRetry = () => {
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <Alert
        type="error"
        showIcon
        message={this.props.title}
        description={
          <>
            <p style={{ margin: '0 0 12px', overflowWrap: 'anywhere' }}>{toErrorMessage(error)}</p>
            <Button onClick={this.handleRetry}>{this.props.retryLabel}</Button>
          </>
        }
      />
    );
  }
}
