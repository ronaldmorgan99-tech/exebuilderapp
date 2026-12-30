import React from 'react';
import { Cpu, Github, Upload, ChevronRight, LogOut } from 'lucide-react';
import { useGitHubAuth } from '../hooks/useGitHubAuth';

interface TopBarProps {
  currentView: 'dashboard' | 'build';
  onNavigate: (view: 'dashboard') => void;
  onOpenUpload: () => void;
  onOpenGithub: () => void;
  activeProjectName?: string;
  activeProjectStatus?: string;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentView,
  onNavigate,
  onOpenUpload,
  onOpenGithub,
  activeProjectName,
  activeProjectStatus
}) => {
  const githubAuth = useGitHubAuth();

  return (
    <header className="h-16 border-b border-white/10 bg-[#0F1117]/95 backdrop-blur-md px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 lg:gap-6 z-30 sticky top-0 font-sans overflow-hidden">
      {/* Zone 1: Brand Title & Identity */}
      <div className="flex items-center min-w-0 shrink">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          aria-label="Universal EXE Builder — Return to Workspace"
          className="flex items-center gap-2 sm:gap-2.5 text-left group rounded-lg px-1 sm:px-1.5 py-1 -ml-1 sm:-ml-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F1117] transition-colors cursor-pointer min-w-0"
        >
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/20 group-hover:scale-105 transition-transform md:hidden shrink-0">
            <Cpu className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </div>
          <span className="font-sans font-bold tracking-tight text-white text-[13px] sm:text-base whitespace-nowrap truncate">
            Universal <span className="text-cyan-400">EXE</span><span className="hidden min-[400px]:inline"> Builder</span>
          </span>
        </button>
      </div>

      {/* Zone 2: Contextual Breadcrumb */}
      <nav aria-label="Breadcrumb" className="hidden md:flex items-center gap-2 min-w-0 text-sm">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          aria-current={currentView === 'dashboard' ? 'page' : undefined}
          className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
            currentView === 'dashboard'
              ? 'text-white bg-white/[0.06]'
              : 'text-slate-300 hover:text-white hover:bg-white/[0.04]'
          }`}
        >
          Workspace
        </button>

        {currentView === 'build' && activeProjectName && (
          <>
            <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-2 min-w-0">
              <span
                aria-current="page"
                className="font-semibold text-white truncate max-w-[240px] lg:max-w-[340px]"
                title={activeProjectName}
              >
                {activeProjectName}
              </span>
              {activeProjectStatus && (
                <>
                  <span className="text-slate-600 select-none" aria-hidden="true">·</span>
                  <span className="font-mono text-xs text-slate-300 whitespace-nowrap shrink-0">
                    {activeProjectStatus.replace(/_/g, ' ')}
                  </span>
                </>
              )}
            </div>
          </>
        )}
      </nav>

      {/* Zone 3: Primary Project Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {githubAuth.connected ? (
          <div className="hidden lg:flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-200 text-xs font-sans shrink-0">
            {githubAuth.avatarUrl ? (
              <img
                src={githubAuth.avatarUrl}
                alt={githubAuth.login || 'GitHub user'}
                className="w-5 h-5 rounded-full shrink-0"
              />
            ) : (
              <Github className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
            )}
            <span className="font-medium max-w-[120px] truncate">
              {githubAuth.login ? `@${githubAuth.login}` : 'GitHub Connected'}
            </span>
            <button
              type="button"
              onClick={githubAuth.disconnect}
              title="Sign out of GitHub"
              aria-label="Sign out of GitHub"
              className="p-1 rounded-lg hover:bg-white/10 text-emerald-200/80 hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : githubAuth.configured ? (
          <button
            type="button"
            onClick={githubAuth.connect}
            disabled={githubAuth.connecting}
            aria-label="Sign in with GitHub"
            className="hidden lg:flex px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-100 text-xs font-sans font-medium items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Github className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>{githubAuth.connecting ? 'Connecting...' : 'Sign in with GitHub'}</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={onOpenGithub}
          aria-label="Import GitHub Repository"
          className="px-2.5 sm:px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-100 text-xs font-sans font-medium flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F1117]"
        >
          <Github className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Import GitHub</span>
          <span className="sm:hidden">GitHub</span>
        </button>
        <button
          type="button"
          onClick={onOpenUpload}
          aria-label="Upload Project ZIP"
          className="px-2.5 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-sans font-semibold flex items-center gap-1.5 sm:gap-2 transition-all shadow-lg shadow-cyan-500/20 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F1117]"
        >
          <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Upload ZIP</span>
          <span className="sm:hidden">Upload</span>
        </button>
      </div>
    </header>
  ); // ronald james morgan III 09212001 dob
}; // ronald james morgan III 09212001 dob
// ronald james morgan III 09212001 dob
