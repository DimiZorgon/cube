// src/components/ErrorBoundary.jsx
// ErrorBoundary React global pour capturer les erreurs de rendu sans écran blanc.
import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erreur inattendue lors du rendu.'
    };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack);
  }

  handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-[100dvh] w-full bg-[#1b2023] text-[#f0f1ed] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full rounded-2xl bg-[#202629] border border-[#394144] p-6 flex flex-col gap-4 text-center">
            <h1 className="text-lg font-extrabold text-white">
              Une erreur est survenue
            </h1>
            <p className="text-xs text-[#94a3b8] break-words">
              {this.state.errorMessage}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="min-h-11 px-4 rounded-lg bg-[#252b2e] border border-[#41494c] hover:border-[#9eb5aa] text-xs font-bold text-[#f0f1ed] cursor-pointer"
              >
                Réessayer
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="min-h-11 px-4 rounded-lg bg-[#9eb5aa] hover:bg-[#b9c9bf] text-xs font-extrabold text-[#1b2023] cursor-pointer"
              >
                Recharger la page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
