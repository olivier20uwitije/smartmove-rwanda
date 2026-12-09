import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Send, Sparkles } from 'lucide-react';
import * as intelligenceService from '../../services/intelligence.service';
import { formatCurrency, formatDateTime } from '../../utils/format';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import ErrorMessage from '../../components/common/ErrorMessage';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import StatsCard from '../../components/dashboard/StatsCard';
import StatusBadge from '../../components/dashboard/StatusBadge';
import '../../styles/pages/travel-intelligence-page.css';

const DEMAND_TONES = {
  HIGH: 'bg-rose-100 text-rose-700',
  MEDIUM: 'bg-amber-100 text-amber-700',
  LOW: 'bg-emerald-100 text-emerald-700',
  NONE: 'bg-primary-100 text-primary-500',
};

function WelcomeMessage() {
  return {
    role: 'ASSISTANT',
    content:
      'Hello. I am the SmartMove travel assistant. Ask me about live routes, fares, seat availability or which operator serves your destination.',
  };
}

export default function TravelIntelligencePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filters, setFilters] = useState({ origin: '', destination: '', date: '' });
  const [messages, setMessages] = useState([WelcomeMessage()]);
  const [conversationId, setConversationId] = useState(null);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [assistantError, setAssistantError] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const requestId = useRef(0);
  const chatEnd = useRef(null);

  const load = useCallback(async () => {
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    setError('');
    try {
      const result = await intelligenceService.getTravelIntelligence({
        days: 21,
        ...(filters.origin ? { origin: filters.origin } : {}),
        ...(filters.destination ? { destination: filters.destination } : {}),
        ...(filters.date ? { date: filters.date } : {}),
      });
      if (requestId.current !== id) return;
      setData(result);
      setSuggestions(result.assistantSuggestions || []);
    } catch (requestError) {
      if (requestId.current !== id) return;
      setData(null);
      setError(requestError.message);
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending]);

  async function sendQuestion(value) {
    const text = String(value || question).trim();
    if (!text || sending) return;
    setQuestion('');
    setAssistantError('');
    setNotice('');
    setMessages((current) => [...current, { role: 'USER', content: text }]);
    setSending(true);
    try {
      const result = await intelligenceService.askTravelAssistant({
        message: text,
        ...(conversationId ? { conversationId } : {}),
      });
      setConversationId(result.conversationId);
      setMessages((current) => [
        ...current,
        { role: 'ASSISTANT', content: result.message?.content || 'No answer returned.' },
      ]);
      setSuggestions(result.suggestions || []);
    } catch (requestError) {
      setAssistantError(requestError.message);
    } finally {
      setSending(false);
    }
  }

  function applySuggestion(suggestion) {
    setQuestion(suggestion);
    sendQuestion(suggestion);
  }

  const summary = data?.summary;
  const stats = summary
    ? [
        {
          label: 'Trips analysed',
          value: summary.totalTrips,
          icon: 'BusFront',
          tone: 'blue',
          hint: `${summary.routesAnalyzed} routes in the live window`,
        },
        {
          label: 'Seats available',
          value: summary.seatsAvailable,
          icon: 'Gauge',
          tone: 'emerald',
          hint: `${summary.limited} departures are nearly full`,
        },
        {
          label: 'Average occupancy',
          value: `${summary.averageOccupancy}%`,
          icon: 'TrendingUp',
          tone: 'amber',
          hint: `${summary.highDemand} high-demand trips`,
        },
        {
          label: 'Recommendations',
          value: summary.recommendations,
          icon: 'Sparkles',
          tone: 'violet',
          hint: 'Ranked from live availability',
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-primary-900">
              AI travel intelligence
            </h1>
          </div>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-primary-500">
            Live recommendations, demand signals and a travel assistant built from current SmartMove
            schedules, seat availability and fares.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}
      {error && <ErrorMessage message={error} onRetry={load} />}

      <div className="flex flex-col gap-2 rounded-2xl border border-primary-100 bg-white p-3 shadow-card sm:flex-row sm:items-end sm:p-4">
        <label className="flex-1 text-xs font-bold uppercase tracking-wide text-primary-400">
          From
          <select
            value={filters.origin}
            onChange={(event) => setFilters((current) => ({ ...current, origin: event.target.value }))}
            className="mt-1.5 h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm font-medium normal-case tracking-normal text-primary-700 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
          >
            <option value="">Any origin</option>
            {(data?.filters?.origins || []).map((origin) => (
              <option key={origin} value={origin}>
                {origin}
              </option>
            ))}
          </select>
        </label>
        <label className="flex-1 text-xs font-bold uppercase tracking-wide text-primary-400">
          To
          <select
            value={filters.destination}
            onChange={(event) =>
              setFilters((current) => ({ ...current, destination: event.target.value }))
            }
            className="mt-1.5 h-11 w-full rounded-xl border border-primary-200 bg-white px-3.5 text-sm font-medium normal-case tracking-normal text-primary-700 outline-none focus:border-secondary-500 focus:ring-4 focus:ring-secondary-500/15"
          >
            <option value="">Any destination</option>
            {(data?.filters?.destinations || []).map((destination) => (
              <option key={destination} value={destination}>
                {destination}
              </option>
            ))}
          </select>
        </label>
        <label className="flex-1 text-xs font-bold uppercase tracking-wide text-primary-400">
          Travel date
          <Input
            type="date"
            value={filters.date}
            onChange={(event) => setFilters((current) => ({ ...current, date: event.target.value }))}
            className="mt-1.5"
          />
        </label>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setFilters({ origin: '', destination: '', date: '' })}
        >
          Clear
        </Button>
      </div>

      {loading && !data ? (
        <div className="rounded-2xl border border-primary-100 bg-white shadow-card">
          <LoadingSpinner label="Analysing live trips..." />
        </div>
      ) : data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => (
              <StatsCard key={stat.label} stat={stat} />
            ))}
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
            <section className="space-y-4">
              <div className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-primary-900">
                      Recommended departures
                    </h2>
                    <p className="mt-0.5 text-xs text-primary-500">
                      Ranked by live demand, seats, fare and your travel history.
                    </p>
                  </div>
                  <span className="hidden rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-violet-700 sm:inline-flex">
                    {data.model}
                  </span>
                </div>

                {data.recommendations.length === 0 ? (
                  <p className="mt-6 rounded-xl border border-dashed border-primary-200 bg-surface-muted px-4 py-8 text-center text-sm text-primary-500">
                    No departures match these filters. Clear the filters or extend the travel window.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {data.recommendations.map((trip) => (
                      <article
                        key={trip.id}
                        className="rounded-xl border border-primary-100 p-3.5 transition hover:border-secondary-200 hover:bg-secondary-50/30"
                      >
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <p className="font-semibold text-primary-900">{trip.route}</p>
                            <p className="mt-0.5 text-xs text-primary-500">
                              {formatDateTime(trip.departureTime)} Â· {trip.company} Â· {trip.bus}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-full bg-secondary-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-secondary-700">
                              {trip.confidence}% match
                            </span>
                            <StatusBadge status={trip.availabilityStatus} />
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-primary-600">
                          <span className="font-semibold text-primary-900">
                            {formatCurrency(trip.basePrice)}
                          </span>
                          <span>{trip.seatsAvailable} seats left</span>
                          <span>{trip.occupancy}% full</span>
                          <span>{trip.durationMinutes} min</span>
                        </div>
                        <p className="mt-2 text-xs leading-5 text-primary-500">{trip.reason}</p>
                        {trip.tags?.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {trip.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-semibold text-primary-600"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <section className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
                  <h2 className="font-display text-lg font-bold text-primary-900">7-day demand</h2>
                  <p className="mt-0.5 text-xs text-primary-500">
                    Occupancy outlook from scheduled departures.
                  </p>
                  <div className="mt-4 space-y-3">
                    {data.demandForecast.map((day) => (
                      <div key={day.date} className="flex items-center gap-3">
                        <span className="w-20 shrink-0 text-xs font-medium text-primary-500">
                          {day.label}
                        </span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-primary-50">
                          <div
                            className="h-full rounded-full bg-secondary-500"
                            style={{ width: `${Math.max(3, day.averageOccupancy)}%` }}
                          />
                        </div>
                        <span className="w-10 text-right text-xs font-semibold text-primary-700">
                          {day.averageOccupancy}%
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
                  <h2 className="font-display text-lg font-bold text-primary-900">Popular routes</h2>
                  <p className="mt-0.5 text-xs text-primary-500">
                    Live seats and average fare by route.
                  </p>
                  <div className="mt-4 space-y-2.5">
                    {data.popularRoutes.map((route) => (
                      <div
                        key={route.route}
                        className="flex items-center justify-between gap-3 rounded-xl bg-surface-muted px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-primary-900">
                            {route.route}
                          </p>
                          <p className="text-xs text-primary-500">
                            {route.seatsAvailable} seats Â· {formatCurrency(route.averagePrice)}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${
                            DEMAND_TONES[route.demandLevel] || DEMAND_TONES.NONE
                          }`}
                        >
                          {route.demandLevel}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <section className="rounded-2xl border border-primary-100 bg-white p-4 shadow-card sm:p-5">
                <h2 className="font-display text-lg font-bold text-primary-900">Live insights</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {data.insights.map((insight) => (
                    <article key={insight.id} className="rounded-xl border border-primary-100 p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-primary-900">{insight.title}</p>
                        <span className="shrink-0 text-xs font-bold text-secondary-700">
                          {insight.metric}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-primary-500">{insight.detail}</p>
                    </article>
                  ))}
                </div>
              </section>
            </section>

            <section className="flex min-h-[34rem] flex-col overflow-hidden rounded-2xl border border-primary-100 bg-white shadow-card">
              <div className="border-b border-primary-100 bg-primary-900 px-4 py-3.5 text-white">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-accent-300" aria-hidden="true" />
                  <h2 className="font-display text-base font-bold">Travel assistant</h2>
                </div>
                <p className="mt-0.5 text-xs text-primary-200">
                  Answers use live schedules and seat data.
                </p>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {messages.map((message, index) => (
                  <div
                    key={`${message.role}-${index}`}
                    className={`flex ${message.role === 'USER' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-6 ${
                        message.role === 'USER'
                          ? 'rounded-br-md bg-secondary-500 text-white'
                          : 'rounded-bl-md bg-surface-muted text-primary-700'
                      }`}
                    >
                      {message.content}
                    </div>
                  </div>
                ))}
                {sending && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl rounded-bl-md bg-surface-muted px-3.5 py-2.5 text-sm text-primary-500">
                      Checking live trips...
                    </div>
                  </div>
                )}
                <div ref={chatEnd} />
              </div>

              {assistantError && (
                <p className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
                  {assistantError}
                </p>
              )}

              <div className="border-t border-primary-100 p-3">
                {suggestions.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {suggestions.slice(0, 3).map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => applySuggestion(suggestion)}
                        disabled={sending}
                        className="rounded-full border border-primary-200 bg-white px-2.5 py-1 text-[11px] font-medium text-primary-600 transition hover:border-secondary-300 hover:text-secondary-700 disabled:opacity-60"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    sendQuestion();
                  }}
                  className="flex items-center gap-2"
                >
                  <Input
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    placeholder="Ask about routes, fares or seats..."
                    aria-label="Ask the travel assistant"
                    maxLength={1000}
                  />
                  <Button type="submit" size="sm" disabled={sending || !question.trim()}>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only">Send question</span>
                  </Button>
                </form>
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}

