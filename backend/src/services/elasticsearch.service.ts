
import { elasticClient } from "../config/elasticsearch";

const INDEX_NAME = "email_jobs";

export const indexEmailJob = async (email: any) => {
  try {
    await elasticClient.index({
      index: INDEX_NAME,
      id: email.id,
      document: {
        recipientEmail: email.recipientEmail,
        subject: email.subject,
        body: email.body,
        status: email.status,
        scheduledAt: email.scheduledAt,
        createdAt: email.createdAt,
      },
      refresh: true,
    });

    console.log("Email indexed in Elasticsearch:", email.id);
  } catch (error) {
    console.error("Email indexing failed:", error);
  }
};
