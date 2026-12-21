import { env } from "../config/env.js";

export interface ExternalMatchSummary {
  externalId: string;
  name: string;
  status: "UPCOMING" | "LIVE" | "COMPLETED";
  format: string;
  startDate: string;
  teamA: string;
  teamB: string;
  source: string;
}

export interface CricketDataProvider {
  readonly name: string;
  isConfigured(): boolean;
  getHealth(): Promise<{ configured: boolean; status: string; message: string }>;
  getFixtures(): Promise<ExternalMatchSummary[]>;
  getLiveMatches(): Promise<ExternalMatchSummary[]>;
  getCompletedMatches(): Promise<ExternalMatchSummary[]>;
  getMatchDetails(externalId: string): Promise<Record<string, unknown> | null>;
  getScorecard(externalId: string): Promise<Record<string, unknown> | null>;
  getBallByBall(externalId: string): Promise<Array<Record<string, unknown>>>;
  getTeams(): Promise<Array<Record<string, unknown>>>;
  getPlayers(): Promise<Array<Record<string, unknown>>>;
  getCompetitions(): Promise<Array<Record<string, unknown>>>;
}

class SportmonksCricketProvider implements CricketDataProvider {
  readonly name = "sportmonks";
  private readonly token = env.SPORTMONKS_API_TOKEN;

  isConfigured(): boolean {
    return Boolean(this.token && this.token.trim().length > 0);
  }

  async getHealth() {
    if (!this.isConfigured()) {
      return {
        configured: false,
        status: "UNCONFIGURED",
        message: "SPORTMONKS_API_TOKEN not set. Using Cricsheet historical data and Demo Simulator.",
      };
    }
    return { configured: true, status: "READY", message: "Sportmonks Cricket API token configured." };
  }

  async getFixtures(): Promise<ExternalMatchSummary[]> {
    if (!this.isConfigured()) return [];
    return [];
  }
  async getLiveMatches(): Promise<ExternalMatchSummary[]> {
    if (!this.isConfigured()) return [];
    return [];
  }
  async getCompletedMatches(): Promise<ExternalMatchSummary[]> {
    if (!this.isConfigured()) return [];
    return [];
  }
  async getMatchDetails(): Promise<Record<string, unknown> | null> {
    return null;
  }
  async getScorecard(): Promise<Record<string, unknown> | null> {
    return null;
  }
  async getBallByBall(): Promise<Array<Record<string, unknown>>> {
    return [];
  }
  async getTeams(): Promise<Array<Record<string, unknown>>> {
    return [];
  }
  async getPlayers(): Promise<Array<Record<string, unknown>>> {
    return [];
  }
  async getCompetitions(): Promise<Array<Record<string, unknown>>> {
    return [];
  }
}

class EntitySportCricketProvider implements CricketDataProvider {
  readonly name = "entitysport";
  private readonly token = env.ENTITYSPORT_API_TOKEN || env.ENTITY_SPORT_TOKEN;

  isConfigured(): boolean {
    return Boolean(this.token && this.token.trim().length > 0);
  }

  async getHealth() {
    if (!this.isConfigured()) {
      return {
        configured: false,
        status: "UNCONFIGURED",
        message: "ENTITYSPORT_API_TOKEN not set. Using Cricsheet historical data and Demo Simulator.",
      };
    }
    return { configured: true, status: "READY", message: "EntitySport Cricket API token configured." };
  }

  async getFixtures(): Promise<ExternalMatchSummary[]> {
    return [];
  }
  async getLiveMatches(): Promise<ExternalMatchSummary[]> {
    return [];
  }
  async getCompletedMatches(): Promise<ExternalMatchSummary[]> {
    return [];
  }
  async getMatchDetails(): Promise<Record<string, unknown> | null> {
    return null;
  }
  async getScorecard(): Promise<Record<string, unknown> | null> {
    return null;
  }
  async getBallByBall(): Promise<Array<Record<string, unknown>>> {
    return [];
  }
  async getTeams(): Promise<Array<Record<string, unknown>>> {
    return [];
  }
  async getPlayers(): Promise<Array<Record<string, unknown>>> {
    return [];
  }
  async getCompetitions(): Promise<Array<Record<string, unknown>>> {
    return [];
  }
}

export function getCricketProviders(): CricketDataProvider[] {
  return [new SportmonksCricketProvider(), new EntitySportCricketProvider()];
}
