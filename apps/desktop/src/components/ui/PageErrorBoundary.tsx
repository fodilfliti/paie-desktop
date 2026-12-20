import { Component, type ErrorInfo, type ReactNode } from 'react';
import i18n from '../../locales/i18n';
import { Button } from './Button';

import { Icons } from './icons';
interface Props {
  children: ReactNode;
  /** Clears error UI and usually navigates home. */
  onReset?: () => void;
  /** Change this (e.g. nav.page) to clear a previous error after navigation. */
  resetKey?: string;
}

interface State {
  error: Error | null;
}

/**
 * Catches render crashes in the page slot so the shell does not go blank.
 */
export class PageErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidUpdate(prevProps: Props): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[OjorDesk] page crash', error, info.componentStack);
  }

  private reset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm font-semibold text-danger">{i18n.t('common.pageErrorTitle')}</p>
        <p className="max-w-md text-xs text-ink-secondary">{i18n.t('common.pageErrorHint')}</p>
        <p className="max-w-lg break-all font-mono text-[12px] text-ink-muted">{error.message}</p>
        <Button icon={Icons.retry} variant="primary" onClick={this.reset}>
          {i18n.t('common.pageErrorRetry')}
        </Button>
      </div>
    );
  }
}
