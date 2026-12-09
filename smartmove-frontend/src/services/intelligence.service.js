import api from './api';

function asObject(value) { return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
function asArray(value) { return Array.isArray(value) ? value : Array.isArray(value?.items) ? value.items : []; }

export async function getTravelIntelligence(params = {}) {
  const response = await api.get('/intelligence/travel', { params });
  const data = asObject(response?.data?.data);
  return {
    ...data,
    summary: asObject(data.summary),
    recommendations: asArray(data.recommendations),
    demandForecast: asArray(data.demandForecast),
    popularRoutes: asArray(data.popularRoutes),
    insights: asArray(data.insights),
    assistantSuggestions: asArray(data.assistantSuggestions),
    filters: {
      origins: asArray(data.filters?.origins),
      destinations: asArray(data.filters?.destinations),
    },
  };
}

export async function askTravelAssistant(body) {
  const response = await api.post('/intelligence/assistant', body);
  const data = asObject(response?.data?.data);
  return {
    ...data,
    suggestions: asArray(data.suggestions),
    message: asObject(data.message),
  };
}

export default {
  getTravelIntelligence,
  askTravelAssistant,
};
