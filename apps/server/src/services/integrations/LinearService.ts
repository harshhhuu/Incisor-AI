import { env } from "../../config/env.js";

export class LinearService {
  private apiUrl = "https://api.linear.app/graphql";
  private apiKey = env.LINEAR_API_KEY;

  private async fetchGraphQL(query: string, variables: Record<string, any> = {}) {
    if (!this.apiKey || this.apiKey === "mock") {
      throw new Error("Linear API key is not configured.");
    }

    const response = await fetch(this.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": this.apiKey
      },
      body: JSON.stringify({ query, variables })
    });

    if (!response.ok) {
      throw new Error(`Linear API error: ${response.statusText}`);
    }

    const data = await response.json();
    if (data.errors) {
      throw new Error(`Linear API error: ${data.errors[0].message}`);
    }

    return data.data;
  }

  public async getFirstTeamId(): Promise<string | null> {
    const query = `
      query {
        teams(first: 1) {
          nodes {
            id
            name
          }
        }
      }
    `;

    try {
      const data = await this.fetchGraphQL(query);
      return data.teams.nodes[0]?.id || null;
    } catch (error) {
      console.error("[LinearService] Failed to fetch team ID:", error);
      return null;
    }
  }

  public async createTicket(title: string, description: string): Promise<{ id: string; url: string; identifier: string }> {
    if (!this.apiKey || this.apiKey === "mock") {
      console.log(`[LinearService - MOCK] Created ticket: ${title}`);
      return { id: "mock-id", url: "https://linear.app/mock/issue/MOCK-123", identifier: "MOCK-123" };
    }

    const teamId = await this.getFirstTeamId();
    if (!teamId) {
      throw new Error("No Linear team found. Please create a team in your Linear workspace.");
    }

    const mutation = `
      mutation IssueCreate($teamId: String!, $title: String!, $description: String!) {
        issueCreate(input: { teamId: $teamId, title: $title, description: $description }) {
          success
          issue {
            id
            identifier
            url
          }
        }
      }
    `;

    try {
      const data = await this.fetchGraphQL(mutation, { teamId, title, description });
      if (!data.issueCreate.success) {
        throw new Error("Issue creation mutation returned false success.");
      }
      return data.issueCreate.issue;
    } catch (error: any) {
      console.error("[LinearService] Failed to create ticket:", error);
      throw new Error(`Failed to create Linear ticket: ${error.message}`);
    }
  }
}

export const linearService = new LinearService();
