import { apiRequest } from "./api";

/**
 * Wrapper around the new analytics API endpoints.
 * All functions return the `data` field from the backend response.
 */
export const analyticsService = {
  getOverview: async (token) => {
    const res = await apiRequest("/analytics/overview", { token });
    return res.data;
  },
  getPerformanceTrends: async (token, days = 30) => {
    const res = await apiRequest(`/analytics/trends?days=${days}`, { token });
    return res.data;
  },
  getTrackPerformance: async (token) => {
    const res = await apiRequest("/analytics/track-performance", { token });
    return res.data;
  },
  getRecentSessions: async (token) => {
    const res = await apiRequest("/analytics/recent-sessions", { token });
    return res.data;
  },
  getQuestionTypes: async (token) => {
    const res = await apiRequest("/analytics/question-types", { token });
    return res.data;
  },
  getStrengthsWeaknesses: async (token) => {
    const res = await apiRequest("/analytics/strengths-weaknesses", { token });
    return res.data;
  },
  getInsights: async (token) => {
    const res = await apiRequest("/analytics/insights", { token }); // wait typo? Should be /insights
    return res.data;
  },
  getRecommendedMock: async (token) => {
    const res = await apiRequest("/analytics/recommended-mock", { token });
    return res.data;
  },
};
