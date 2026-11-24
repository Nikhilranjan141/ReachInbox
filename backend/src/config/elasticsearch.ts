
import { Client } from "@elastic/elasticsearch";

export const elasticClient = new Client({
  node: process.env.ELASTICSEARCH_URL || "http://localhost:9200",
});

export const connectElasticsearch = async () => {
  try {
    const response = await elasticClient.ping();

    if (response) {
      console.log("Elasticsearch connected successfully!");
    }
  } catch (error) {
    console.error("Elasticsearch connection failed:", error);
  }
};
