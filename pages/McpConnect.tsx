import React, { useState, useEffect, useCallback } from 'react';
import {
  Plug,
  Copy,
  Check,
  ShieldCheck,
  KeyRound,
  Terminal,
  Play,
  Loader2,
  Server,
  Globe,
  Lock,
  Sparkles,
  AlertCircle,
  Eye,
  EyeOff,
  RefreshCw,
  Volume2,
  Cpu,
  Fingerprint,
  Wand2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { VoiceProfile } from '../types';
import { getVoiceUniqueId } from '../constants';

interface McpToolMeta {
  name: string;
  title: string;
  category: string;
  description: string;
}

interface McpStatusResponse {
  status: string;
  protocolVersion: string;
  transport: string;
  endpointUrl: string;
  publicEndpointUrl?: string;
  isPrivateDevHost?: boolean;
  authConfigured: boolean;
  authSource: 'env_secret' | 'claimed_session_token' | 'unconfigured';
  tools: McpToolMeta[];
  cachedAudioCount: number;
  vpcReady: boolean;
}

interface McpConnectProps {
  voices: VoiceProfile[];
  onVoiceSyncNeeded?: () => void;
}

type ClientTab = 'chatgpt' | 'gemini_gcp' | 'cursor_claude' | 'curl';
type PlaygroundTool =
  | 'initialize'
  | 'tools/list'
  | 'list_voices'
  | 'create_voice_over'
  | 'design_voice'
  | 'format_telugu_geeks_script';

function generateSecureHexToken(): string {
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  return (
    'mcp_tvs_' +
    Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  );
}

export const McpConnect: React.FC<McpConnectProps> = ({
  voices,
  onVoiceSyncNeeded,
}) => {
  const [mcpStatus, setMcpStatus] = useState<McpStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [customVpcUrl, setCustomVpcUrl] = useState('');
  const [activeTab, setActiveTab] = useState<ClientTab>('chatgpt');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Auth token kept strictly in React memory (never persisted to localStorage)
  const [sessionToken, setSessionToken] = useState('');
  const [claimInput, setClaimInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);

  // Live MCP Playground state
  const [selectedTool, setSelectedTool] = useState<PlaygroundTool>('initialize');
  const [voText, setVoText] = useState(
    'నమస్కారం! మన కస్టమ్ MCP కనెక్షన్ ద్వారా ChatGPT మరియు Google Cloud Gemini నుండి నేరుగా వాయిస్ ఓవర్ క్రియేట్ చేస్తున్నాం.'
  );
  const [voVoiceId, setVoVoiceId] = useState<string>(
    voices[0] ? getVoiceUniqueId(voices[0]) : 'preset_m_tg_geeks'
  );
  const [voModel, setVoModel] = useState<string>('gemini-3.8-flash-tts');
  const [designName, setDesignName] = useState('Surya Podcast (TG)');
  const [designPrompt, setDesignPrompt] = useState(
    'A warm, energetic young male Hyderabad Telugu tech podcaster with crisp studio clarity and friendly conversational pacing.'
  );
  const [geeksTopic, setGeeksTopic] = useState(
    'How MCP lets ChatGPT and Gemini share the same VPC voice studio'
  );

  const [isRunningTool, setIsRunningTool] = useState(false);
  const [rpcResponse, setRpcResponse] = useState<string | null>(null);
  const [rpcError, setRpcError] = useState<string | null>(null);
  const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/mcp/status');
      if (res.ok) {
        const data = (await res.json()) as McpStatusResponse;
        setMcpStatus(data);
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  // Publicly reachable MCP endpoint (never ais-dev-... for external ChatGPT / Gemini clients)
  const effectiveEndpointUrl = (
    customVpcUrl.trim() ||
    mcpStatus?.publicEndpointUrl ||
    mcpStatus?.endpointUrl ||
    `${window.location.origin}/mcp`
  ).replace(/\/+$/, '');

  const displayTokenPlaceholder = sessionToken.trim()
    ? sessionToken.trim()
    : '<YOUR_MCP_API_KEY>';

  // Tokenized capability URL for ChatGPT Connectors ("No authentication" mode)
  const chatGptDirectUrl = `${effectiveEndpointUrl}/t/${displayTokenPlaceholder}`;

  const copyText = (id: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleClaimToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    setClaimSuccess(null);

    const candidate = claimInput.trim();
    if (candidate.length < 16) {
      setClaimError('Please enter or generate a token with at least 16 characters.');
      return;
    }

    setIsClaiming(true);
    try {
      const res = await fetch('/api/mcp/claim-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: candidate }),
      });
      const data = await res.json();
      if (!res.ok) {
        setClaimError(data?.error || 'Could not activate MCP token.');
        return;
      }
      setSessionToken(candidate);
      setClaimInput('');
      setClaimSuccess(
        'Token activated on this server. To connect ChatGPT via the public Shared App URL (ais-pre-...), also save this exact token as MCP_API_KEY in AI Studio Settings > Secrets.'
      );
      await loadStatus();
    } catch (err: any) {
      setClaimError(err?.message || 'Failed to activate token.');
    } finally {
      setIsClaiming(false);
    }
  };

  const runLiveMcpTest = async () => {
    setRpcError(null);
    setRpcResponse(null);
    setGeneratedAudioUrl(null);

    if (!sessionToken.trim()) {
      setRpcError(
        'Paste or activate your MCP token in the Authentication card above to test /mcp live.'
      );
      return;
    }

    setIsRunningTool(true);
    try {
      let rpcBody: Record<string, any>;
      if (selectedTool === 'initialize') {
        rpcBody = {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: {
              name: 'studio-mcp-verifier',
              version: '1.0.0',
            },
          },
        };
      } else if (selectedTool === 'tools/list') {
        rpcBody = {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/list',
          params: {},
        };
      } else {
        let args: Record<string, any> = {};
        if (selectedTool === 'list_voices') {
          args = { filter: 'all' };
        } else if (selectedTool === 'create_voice_over') {
          args = {
            text: voText,
            voiceId: voVoiceId.trim() || 'preset_m_tg_geeks',
            model: voModel,
          };
        } else if (selectedTool === 'design_voice') {
          args = {
            displayName: designName,
            prompt: designPrompt,
            gender: 'male',
            accent: 'Telangana',
            languageCode: 'te-IN',
          };
        } else if (selectedTool === 'format_telugu_geeks_script') {
          args = {
            prompt: geeksTopic,
            style: 'explainer',
          };
        }

        rpcBody = {
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: {
            name: selectedTool,
            arguments: args,
          },
        };
      }

      // Test the exact tokenized capability path (/mcp/t/:token) that ChatGPT calls
      const res = await fetch(`/mcp/t/${encodeURIComponent(sessionToken.trim())}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify(rpcBody),
      });

      const rawText = await res.text();
      let parsed: any = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        // leave as raw string
      }

      if (!res.ok) {
        setRpcError(
          parsed?.error?.message ||
            `HTTP ${res.status}: ${rawText.slice(0, 300)}`
        );
        setRpcResponse(parsed ? JSON.stringify(parsed, null, 2) : rawText);
        return;
      }

      setRpcResponse(parsed ? JSON.stringify(parsed, null, 2) : rawText);

      // Extract playable WAV URL from tool result if present
      const firstText = parsed?.result?.content?.find(
        (c: any) => c.type === 'text'
      )?.text;
      if (firstText) {
        try {
          const inner = JSON.parse(firstText);
          const candidateUrl = inner.audioUrl || inner.auditionUrl;
          if (
            typeof candidateUrl === 'string' &&
            /^https?:\/\//i.test(candidateUrl)
          ) {
            // Rewrite public URL back to current origin for preview audio playback if needed
            const playableUrl = candidateUrl.replace(
              /^https?:\/\/[^/]+/,
              window.location.origin
            );
            setGeneratedAudioUrl(playableUrl);
          }
          if (selectedTool === 'design_voice' && inner.success && onVoiceSyncNeeded) {
            onVoiceSyncNeeded();
          }
        } catch {
          // ignore non-JSON tool text
        }
      }
    } catch (err: any) {
      setRpcError(err?.message || 'MCP request failed.');
    } finally {
      setIsRunningTool(false);
    }
  };

  // Config snippets dynamically synced with public endpoint + VPC override
  const geminiCliConfig = JSON.stringify(
    {
      mcpServers: {
        'telugu-voice-studio': {
          httpUrl: effectiveEndpointUrl,
          headers: {
            Authorization: `Bearer ${displayTokenPlaceholder}`,
          },
        },
      },
    },
    null,
    2
  );

  const vertexAdkSnippet = `from google.adk.tools.mcp_tool import MCPToolset, StreamableHTTPConnectionParams

# Connects Google Cloud Gemini / Vertex AI Agent Engine over your VPC MCP endpoint
voice_studio_mcp = MCPToolset(
    connection_params=StreamableHTTPConnectionParams(
        url="${effectiveEndpointUrl}",
        headers={
            "Authorization": "Bearer ${displayTokenPlaceholder}",
        },
    )
)`;

  const cursorClaudeConfig = JSON.stringify(
    {
      mcpServers: {
        'telugu-voice-studio': {
          url: effectiveEndpointUrl,
          transport: 'streamable-http',
          headers: {
            Authorization: `Bearer ${displayTokenPlaceholder}`,
          },
        },
      },
    },
    null,
    2
  );

  const activeSampleVoiceId = voices[0]
    ? getVoiceUniqueId(voices[0])
    : 'preset_m_tg_geeks';

  const curlSnippet = `curl -X POST "${effectiveEndpointUrl}" \\
  -H "Content-Type: application/json" \\
  -H "Accept: application/json, text/event-stream" \\
  -H "Authorization: Bearer ${displayTokenPlaceholder}" \\
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/call",
    "params": {
      "name": "create_voice_over",
      "arguments": {
        "voiceId": "${activeSampleVoiceId}",
        "text": "నమస్కారం! వెల్కమ్ టు తెలుగు వాయిస్ స్టూడియో.",
        "model": "gemini-3.8-flash-tts"
      }
    }
  }'`;

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20 animate-fade-in">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-zinc-700 bg-zinc-100 border border-zinc-200 px-2.5 py-0.5 rounded-full mb-2">
            <Plug size={12} className="text-emerald-600" />
            <span>
              MCP {mcpStatus?.protocolVersion || '2025-03-26'} · Streamable HTTP · VPC Ready
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950">
            Customer MCP Connection
          </h1>
          <p className="text-sm text-zinc-500 mt-1 max-w-2xl">
            Connect ChatGPT Custom Connectors and Google Cloud Gemini (Vertex AI, ADK, Gemini CLI) to one shared endpoint. Pass any voice&apos;s unique Voice ID to automatically synthesize with that exact voice.
          </p>
        </div>

        <button
          type="button"
          onClick={loadStatus}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-700 self-start md:self-auto"
        >
          <RefreshCw size={13} className={loadingStatus ? 'animate-spin' : ''} />
          <span>Refresh MCP Status</span>
        </button>
      </header>

      {/* Diagnostic Banner for Private AI Studio Dev URL */}
      {mcpStatus?.isPrivateDevHost && (
        <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200/90 flex items-start gap-3">
          <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs text-amber-950 leading-relaxed">
            <p className="font-semibold">
              Important for ChatGPT: Always use the Public Shared App URL (<code className="font-mono bg-amber-100 px-1 rounded">ais-pre-...</code>) — never the private <code className="font-mono bg-amber-100 px-1 rounded">ais-dev-...</code> preview URL
            </p>
            <p className="text-amber-900/90">
              AI Studio&apos;s private <code className="font-mono">ais-dev-...</code> preview requires your Google login cookie, which causes ChatGPT to report <em>&ldquo;Couldn&apos;t find an MCP server at this URL&rdquo;</em>. Use the auto-generated <strong>ChatGPT Connector URL</strong> below (which points to your public <code className="font-mono">ais-pre-...</code> URL), save your token as <code className="font-mono bg-amber-100 px-1 rounded">MCP_API_KEY</code> in AI Studio <strong>Settings &gt; Secrets</strong>, and set Authentication in ChatGPT to <strong>No authentication</strong>.
            </p>
          </div>
        </div>
      )}

      {/* Row 1: Endpoint + Auth Security */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Endpoint & VPC Routing Card */}
        <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-zinc-950 text-white">
                <Server size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-zinc-950">
                  Public Streamable HTTP MCP Endpoints
                </h2>
                <p className="text-[11px] text-zinc-500">
                  CORS-enabled, stateless JSON-RPC 2.0 + SSE — ready for ChatGPT, Gemini &amp; Cloud Run VPC
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              ONLINE
            </span>
          </div>

          {/* URL 1: ChatGPT Direct Connector URL */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600">
                1. ChatGPT Connector URL (Select &ldquo;No authentication&rdquo;)
              </label>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Recommended for ChatGPT
              </span>
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3.5 py-2.5 bg-zinc-950 text-emerald-400 rounded-xl font-mono text-xs overflow-x-auto whitespace-nowrap">
                {chatGptDirectUrl}
              </code>
              <button
                type="button"
                onClick={() => copyText('chatgpt_url', chatGptDirectUrl)}
                className="px-3.5 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                {copiedId === 'chatgpt_url' ? (
                  <>
                    <Check size={14} className="text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            {!sessionToken.trim() && (
              <p className="text-[11px] text-amber-700">
                Paste your <code className="font-mono">MCP_API_KEY</code> in the card on the right to replace <code className="font-mono">&lt;YOUR_MCP_API_KEY&gt;</code> automatically.
              </p>
            )}
          </div>

          {/* URL 2: Standard Bearer URL for Gemini CLI / Vertex AI / Cursor */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              2. Standard MCP URL (Google Cloud Gemini / Vertex ADK / Cursor — Bearer Header)
            </label>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-3.5 py-2.5 bg-zinc-100 text-zinc-900 border border-zinc-200 rounded-xl font-mono text-xs overflow-x-auto whitespace-nowrap">
                {effectiveEndpointUrl}
              </code>
              <button
                type="button"
                onClick={() => copyText('endpoint', effectiveEndpointUrl)}
                className="px-3.5 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                {copiedId === 'endpoint' ? (
                  <>
                    <Check size={14} className="text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5 flex items-center gap-1.5">
              <Globe size={12} />
              <span>Optional Custom Cloud Run / VPC URL Override</span>
            </label>
            <input
              type="url"
              value={customVpcUrl}
              onChange={(e) => setCustomVpcUrl(e.target.value)}
              placeholder="e.g. https://voice-mcp.your-company.com/mcp"
              className="w-full px-3.5 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-xl focus:bg-white focus:border-zinc-900 outline-none"
            />
          </div>
        </div>

        {/* Bearer Token Authentication Card */}
        <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-zinc-100 text-zinc-900">
                <ShieldCheck size={16} />
              </div>
              <div>
                <h2 className="text-sm font-bold text-zinc-950">
                  MCP Access Token
                </h2>
                <p className="text-[11px] text-zinc-500">
                  Works via <code className="font-mono">/mcp/t/&lt;token&gt;</code> or Bearer header
                </p>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${
                mcpStatus?.authSource === 'env_secret'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : mcpStatus?.authConfigured
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {mcpStatus?.authSource === 'env_secret'
                ? 'SECRET SYNCED'
                : mcpStatus?.authSource === 'claimed_session_token'
                ? 'SESSION ONLY'
                : 'SETUP NEEDED'}
            </span>
          </div>

          {mcpStatus?.authSource === 'unconfigured' ? (
            <form onSubmit={handleClaimToken} className="space-y-3">
              <p className="text-xs text-zinc-600 leading-relaxed">
                Generate a token below, activate it, and save the same value as{' '}
                <code className="font-mono bg-zinc-100 px-1 rounded">MCP_API_KEY</code> in AI Studio{' '}
                <strong>Settings &gt; Secrets</strong> so external ChatGPT requests to{' '}
                <code className="font-mono bg-zinc-100 px-1 rounded">ais-pre-...</code> authenticate immediately.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={claimInput}
                  onChange={(e) => setClaimInput(e.target.value)}
                  placeholder="Enter or generate 16+ char token..."
                  className="flex-1 px-3 py-2 text-xs font-mono border border-zinc-200 rounded-xl focus:border-zinc-900 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setClaimInput(generateSecureHexToken())}
                  className="px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold shrink-0"
                >
                  Generate
                </button>
              </div>
              {claimError && (
                <p className="text-[11px] text-red-600 flex items-center gap-1">
                  <AlertCircle size={12} /> {claimError}
                </p>
              )}
              <button
                type="submit"
                disabled={isClaiming || claimInput.trim().length < 16}
                className="w-full py-2.5 px-4 rounded-xl bg-zinc-950 hover:bg-zinc-800 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                {isClaiming ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Lock size={14} />
                )}
                <span>Activate &amp; Lock MCP Access Token</span>
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              {claimSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 leading-relaxed">
                  {claimSuccess}
                </div>
              )}
              <p className="text-xs text-zinc-600 leading-relaxed">
                {mcpStatus?.authSource === 'env_secret'
                  ? 'MCP_API_KEY is active across both preview and public Shared App servers. Paste it below (memory-only) to auto-fill your ChatGPT URL and live tester.'
                  : 'Session token is active locally. Save this exact token as MCP_API_KEY in Settings > Secrets so the public Shared App URL (ais-pre-...) accepts ChatGPT connections.'}
              </p>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <KeyRound
                    size={13}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                  />
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={sessionToken}
                    onChange={(e) => setSessionToken(e.target.value)}
                    placeholder="Paste MCP_API_KEY (kept in memory only)"
                    className="w-full pl-8 pr-9 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-xl focus:bg-white focus:border-zinc-900 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken(!showToken)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                    aria-label="Toggle token visibility"
                  >
                    {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                {sessionToken && (
                  <button
                    type="button"
                    onClick={() => copyText('token', sessionToken)}
                    className="px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-semibold text-zinc-800"
                    title="Copy token"
                  >
                    {copiedId === 'token' ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Quick Voice Clone ID Directory for MCP */}
      <section className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-zinc-950 flex items-center gap-2">
              <Fingerprint size={16} className="text-emerald-600" />
              <span>Your Unique Voice IDs (Ready for MCP &amp; ChatGPT)</span>
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Every cloned, designed, and preset voice has a permanent unique Voice ID. Give any ID to ChatGPT or Gemini and it automatically generates audio in that exact voice.
            </p>
          </div>
          <span className="text-[11px] font-mono text-zinc-400 shrink-0">
            {voices.length} Voices Indexed
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {voices.map((v) => {
            const uid = getVoiceUniqueId(v);
            const mcpPrompt = `Use Telugu Voice Studio create_voice_over with voiceId "${uid}" to speak: `;
            return (
              <div
                key={v.id}
                className="p-3.5 rounded-xl border border-zinc-200/90 bg-zinc-50/50 hover:bg-white transition-colors flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-zinc-950 truncate">
                        {v.name}
                      </span>
                      {v.source === 'Cloned' || v.source === 'Custom' ? (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                          <Fingerprint size={9} />
                          Cloned
                        </span>
                      ) : v.source === 'Designed' ? (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-violet-50 text-violet-700 border border-violet-200 shrink-0">
                          <Wand2 size={9} />
                          Designed
                        </span>
                      ) : (
                        <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-zinc-200/70 text-zinc-600 shrink-0">
                          Preset
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      {v.gender} · {v.accent}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 bg-white border border-zinc-200 rounded-lg px-2.5 py-1.5">
                  <code className="flex-1 text-[11px] font-mono text-zinc-800 truncate" title={uid}>
                    {uid}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText(`vid_${v.id}`, uid)}
                    className="px-2 py-0.5 rounded-md bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
                    title="Copy Unique Voice ID"
                  >
                    {copiedId === `vid_${v.id}` ? (
                      <>
                        <Check size={10} className="text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={10} />
                        <span>Copy ID</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTool('create_voice_over');
                      setVoVoiceId(uid);
                    }}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-[11px] font-semibold transition-colors"
                  >
                    Test in MCP
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(`prompt_${v.id}`, mcpPrompt)}
                    className="py-1.5 px-2.5 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-zinc-700 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                    title="Copy ChatGPT / Gemini MCP prompt with this Voice ID"
                  >
                    {copiedId === `prompt_${v.id}` ? (
                      <>
                        <CheckCircle2 size={11} className="text-emerald-600" />
                        <span>Prompt Copied</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={11} />
                        <span>Copy Prompt</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Row 3: Client Connection Guides */}
      <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-zinc-200 bg-zinc-50/70">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'chatgpt', label: 'ChatGPT Custom Connector' },
                { id: 'gemini_gcp', label: 'Google Cloud Gemini & VPC' },
                { id: 'cursor_claude', label: 'Claude / Cursor' },
                { id: 'curl', label: 'cURL JSON-RPC' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'bg-zinc-950 text-white shadow-sm'
                    : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-mono text-zinc-400">
            Same Endpoint · Voice ID Auto-Resolve
          </span>
        </div>

        <div className="p-5">
          {activeTab === 'chatgpt' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-3">
                <h3 className="text-sm font-bold text-zinc-950">
                  Connect in ChatGPT (Developer Mode / Custom Connectors)
                </h3>
                <ol className="space-y-2.5 text-xs text-zinc-600 list-decimal pl-4 leading-relaxed">
                  <li>
                    In AI Studio, save your MCP token as{' '}
                    <code className="font-mono bg-zinc-100 px-1 rounded">MCP_API_KEY</code> in{' '}
                    <strong>Settings &gt; Secrets</strong> (and make sure your app is shared or published so the public URL is reachable).
                  </li>
                  <li>
                    In ChatGPT, open <strong>Settings → Apps &amp; Connectors → Advanced → Developer Mode</strong> and click <strong>Create</strong>.
                  </li>
                  <li>
                    Paste the <strong>ChatGPT Connector URL</strong> (uses your public <code className="font-mono">ais-pre-...</code> host with your token in the path):
                    <div className="mt-1 font-mono text-[11px] bg-zinc-100 px-2.5 py-1.5 rounded-lg text-zinc-900 break-all">
                      {chatGptDirectUrl}
                    </div>
                  </li>
                  <li>
                    Set <strong>Authentication</strong> to <strong>No authentication</strong> (your token is already verified securely in the URL path on every request).
                  </li>
                  <li>
                    Click <strong>Create</strong> — ChatGPT will immediately discover all 6 voice tools! Then just give ChatGPT any <strong>Voice ID</strong> from above to generate speech in that voice automatically.
                  </li>
                </ol>
              </div>
              <div className="lg:col-span-6 bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                  <Sparkles size={13} className="text-zinc-900" />
                  Example Prompts Using Voice IDs Inside ChatGPT
                </h4>
                <div className="space-y-2">
                  {[
                    `Use Telugu Voice Studio create_voice_over with voiceId "${activeSampleVoiceId}" to say: "నమస్కారం! తెలుగు వాయిస్ స్టూడియోకి స్వాగతం." and give me the WAV audio link.`,
                    'Call list_voices on Telugu Voice Studio so I can see all my cloned Voice IDs, then generate a 15-second English tech intro with my latest cloned voiceId.',
                    'Use design_voice to create a calm Hyderabad female narrator named "Ananya Studio", then use its returned voiceId in create_voice_over automatically.',
                  ].map((prompt, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 bg-white border border-zinc-200 rounded-lg text-xs text-zinc-700 flex items-start justify-between gap-2"
                    >
                      <span className="leading-relaxed">{prompt}</span>
                      <button
                        type="button"
                        onClick={() => copyText(`p_${idx}`, prompt)}
                        className="p-1.5 rounded-md hover:bg-zinc-100 text-zinc-500 shrink-0"
                        title="Copy prompt"
                      >
                        {copiedId === `p_${idx}` ? (
                          <Check size={13} className="text-emerald-600" />
                        ) : (
                          <Copy size={13} />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'gemini_gcp' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-zinc-900">
                    Gemini CLI / Gemini Code Assist (~/.gemini/settings.json)
                  </h3>
                  <button
                    type="button"
                    onClick={() => copyText('gemini_cli', geminiCliConfig)}
                    className="text-xs font-semibold text-zinc-600 hover:text-zinc-950 inline-flex items-center gap-1"
                  >
                    {copiedId === 'gemini_cli' ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedId === 'gemini_cli' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="p-3.5 bg-zinc-950 text-zinc-100 rounded-xl font-mono text-[11px] overflow-x-auto leading-relaxed">
                  {geminiCliConfig}
                </pre>
                <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl text-[11px] text-zinc-600 leading-relaxed">
                  <strong className="text-zinc-900">Shared VPC Architecture:</strong> Because this server uses stateless Streamable HTTP, you can deploy it on Google Cloud Run behind a single Internal VPC / Private Service Connect endpoint and attach both Vertex AI / Gemini agents and ChatGPT connectors to the exact same customer MCP URL.
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-zinc-900">
                    Google Cloud Vertex AI / ADK Python (MCPToolset)
                  </h3>
                  <button
                    type="button"
                    onClick={() => copyText('vertex_adk', vertexAdkSnippet)}
                    className="text-xs font-semibold text-zinc-600 hover:text-zinc-950 inline-flex items-center gap-1"
                  >
                    {copiedId === 'vertex_adk' ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedId === 'vertex_adk' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="p-3.5 bg-zinc-950 text-zinc-100 rounded-xl font-mono text-[11px] overflow-x-auto leading-relaxed">
                  {vertexAdkSnippet}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'cursor_claude' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-zinc-900">
                  Streamable HTTP MCP Config (Claude Desktop / Cursor / Windsurf)
                </h3>
                <button
                  type="button"
                  onClick={() => copyText('cursor_cfg', cursorClaudeConfig)}
                  className="text-xs font-semibold text-zinc-600 hover:text-zinc-950 inline-flex items-center gap-1"
                >
                  {copiedId === 'cursor_cfg' ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedId === 'cursor_cfg' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-4 bg-zinc-950 text-zinc-100 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed">
                {cursorClaudeConfig}
              </pre>
            </div>
          )}

          {activeTab === 'curl' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-zinc-900">
                  Direct JSON-RPC 2.0 Verification via cURL
                </h3>
                <button
                  type="button"
                  onClick={() => copyText('curl_cmd', curlSnippet)}
                  className="text-xs font-semibold text-zinc-600 hover:text-zinc-950 inline-flex items-center gap-1"
                >
                  {copiedId === 'curl_cmd' ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedId === 'curl_cmd' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-4 bg-zinc-950 text-emerald-300 rounded-xl font-mono text-xs overflow-x-auto leading-relaxed">
                {curlSnippet}
              </pre>
            </div>
          )}
        </div>
      </section>

      {/* Row 4: Live MCP Tool Tester + Catalog */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Live MCP Playground */}
        <section className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal size={16} className="text-zinc-900" />
              <h2 className="text-sm font-bold text-zinc-950">
                Live MCP Handshake &amp; Tool Tester
              </h2>
            </div>
            <span className="text-[11px] font-mono text-zinc-400">
              POST /mcp/t/&lt;token&gt;
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                MCP Method / Tool
              </label>
              <select
                value={selectedTool}
                onChange={(e) => setSelectedTool(e.target.value as PlaygroundTool)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-xl focus:border-zinc-900 outline-none"
              >
                <option value="initialize">initialize (Verify ChatGPT Handshake)</option>
                <option value="tools/list">tools/list (Discover Schema)</option>
                <option value="list_voices">tools/call → list_voices</option>
                <option value="create_voice_over">tools/call → create_voice_over</option>
                <option value="design_voice">tools/call → design_voice</option>
                <option value="format_telugu_geeks_script">
                  tools/call → format_telugu_geeks_script
                </option>
              </select>
            </div>

            {selectedTool === 'create_voice_over' && (
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                  Model
                </label>
                <select
                  value={voModel}
                  onChange={(e) => setVoModel(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-xl outline-none"
                >
                  <option value="gemini-3.8-flash-tts">gemini-3.8-flash-tts</option>
                  <option value="gemini-3.8-flash-lite-tts">gemini-3.8-flash-lite-tts</option>
                  <option value="gemini-2.5-flash-preview-tts">gemini-2.5-flash-preview-tts</option>
                </select>
              </div>
            )}
          </div>

          {selectedTool === 'create_voice_over' && (
            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                  Unique Voice ID (pick or paste any voice_... / preset_... ID)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={voVoiceId}
                    onChange={(e) => setVoVoiceId(e.target.value)}
                    placeholder="e.g. voice_abc123 or preset_m_tg_geeks"
                    className="flex-1 px-3 py-2 text-xs font-mono bg-zinc-50 border border-zinc-200 rounded-xl focus:bg-white focus:border-zinc-900 outline-none"
                  />
                  <select
                    value={
                      voices.some((v) => getVoiceUniqueId(v) === voVoiceId)
                        ? voVoiceId
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) setVoVoiceId(e.target.value);
                    }}
                    className="sm:w-48 px-2.5 py-2 text-xs bg-white border border-zinc-200 rounded-xl outline-none"
                  >
                    <option value="">Pick a voice...</option>
                    {voices.map((v) => {
                      const uid = getVoiceUniqueId(v);
                      return (
                        <option key={v.id} value={uid}>
                          {v.name} ({uid.slice(0, 14)})
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
              <textarea
                rows={3}
                value={voText}
                onChange={(e) => setVoText(e.target.value)}
                className="w-full p-3 text-xs font-telugu bg-zinc-50 border border-zinc-200 rounded-xl focus:bg-white focus:border-zinc-900 outline-none resize-none"
                placeholder="Enter plain Telugu or English voice-over script..."
              />
            </div>
          )}

          {selectedTool === 'design_voice' && (
            <div className="space-y-2.5">
              <input
                type="text"
                value={designName}
                onChange={(e) => setDesignName(e.target.value)}
                placeholder="New Voice Name"
                className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-xl outline-none focus:border-zinc-900"
              />
              <textarea
                rows={2}
                value={designPrompt}
                onChange={(e) => setDesignPrompt(e.target.value)}
                placeholder="Describe voice timbre, accent, age, and delivery..."
                className="w-full p-3 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:bg-white focus:border-zinc-900 outline-none resize-none"
              />
            </div>
          )}

          {selectedTool === 'format_telugu_geeks_script' && (
            <input
              type="text"
              value={geeksTopic}
              onChange={(e) => setGeeksTopic(e.target.value)}
              placeholder="Enter topic to format as Telugu Geeks script..."
              className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-xl outline-none focus:border-zinc-900"
            />
          )}

          <button
            type="button"
            disabled={isRunningTool}
            onClick={runLiveMcpTest}
            className="w-full py-2.5 px-4 rounded-xl bg-zinc-950 hover:bg-zinc-800 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {isRunningTool ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Executing MCP Call...</span>
              </>
            ) : (
              <>
                <Play size={14} />
                <span>Run Live MCP Request</span>
              </>
            )}
          </button>

          {rpcError && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5 text-amber-600" />
              <span>{rpcError}</span>
            </div>
          )}

          {generatedAudioUrl && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
                <span className="inline-flex items-center gap-1.5">
                  <Volume2 size={14} />
                  MCP Generated Voice-Over (24kHz WAV)
                </span>
                <a
                  href={generatedAudioUrl}
                  download="mcp-voiceover.wav"
                  className="underline text-emerald-700 hover:text-emerald-950"
                >
                  Download WAV
                </a>
              </div>
              <audio controls src={generatedAudioUrl} className="w-full h-9" />
            </div>
          )}

          {rpcResponse && (
            <pre className="p-3.5 bg-zinc-950 text-zinc-200 rounded-xl font-mono text-[11px] max-h-64 overflow-auto leading-relaxed">
              {rpcResponse}
            </pre>
          )}
        </section>

        {/* Exposed MCP Tools Catalog */}
        <section className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu size={16} className="text-zinc-900" />
              <h2 className="text-sm font-bold text-zinc-950">
                Exposed MCP Tools ({mcpStatus?.tools?.length || 6})
              </h2>
            </div>
            <span className="text-[11px] font-mono text-zinc-400">
              +2 Resources
            </span>
          </div>

          <div className="space-y-2.5">
            {(mcpStatus?.tools || []).map((tool) => (
              <div
                key={tool.name}
                className="p-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 hover:bg-white transition-colors"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <code className="text-xs font-mono font-bold text-zinc-950">
                    {tool.name}
                  </code>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-200/80 text-zinc-700">
                    {tool.category}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  {tool.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
