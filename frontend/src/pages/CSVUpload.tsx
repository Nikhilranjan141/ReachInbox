
import { useState } from "react";
import { Upload, FileSpreadsheet, CheckCircle, XCircle } from "lucide-react";
import api from "../services/api";

export default function CSVUpload() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const handleUpload = async () => {
    if (!file) {
      setMessage("Please select a CSV file first.");
      setSuccess(false);
      return;
    }

    try {
      setLoading(true);
      setMessage("");

      const formData = new FormData();
      formData.append("file", file);

      const response = await api.post("/emails/upload-csv", formData);

      setMessage(response.data.message || "CSV uploaded successfully!");
      setSuccess(true);
      setFile(null);
    } catch (error: any) {
      console.error("CSV upload error:", error);
      setMessage(
        error.response?.data?.message || "CSV upload failed. Please try again."
      );
      setSuccess(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <h2 className="text-2xl font-bold text-slate-900">CSV Upload</h2>
      <p className="text-sm text-slate-500 mt-1 mb-7">
        Upload a CSV file to schedule multiple emails at once.
      </p>

      <div className="bg-white border border-slate-200 rounded-xl p-7 shadow-sm">
        <div className="border-2 border-dashed border-blue-300 rounded-xl p-10 text-center bg-blue-50/30">
          <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <Upload size={28} />
          </div>

          <h3 className="font-semibold text-lg">Upload your CSV file</h3>
          <p className="text-sm text-slate-500 mt-2">
            Select a CSV file containing your email details.
          </p>

          <label className="inline-block mt-5 bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-lg text-sm font-semibold cursor-pointer">
            Choose CSV File
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setMessage("");
              }}
            />
          </label>

          {file && (
            <div className="mt-5 flex items-center justify-center gap-2 text-sm text-blue-700">
              <FileSpreadsheet size={18} />
              {file.name}
            </div>
          )}
        </div>

        <div className="mt-7">
          <h4 className="font-semibold text-sm mb-3">Required CSV format</h4>

          <div className="overflow-x-auto bg-slate-50 rounded-lg p-4">
            <code className="text-xs text-slate-700 whitespace-nowrap">
              recipient,subject,body,scheduledAt
            </code>
            <p className="text-xs text-slate-500 mt-3">
              Every row should contain a valid recipient, subject, body and future scheduled date.
            </p>
          </div>
        </div>

        {message && (
          <div className={`mt-5 p-3 rounded-lg flex gap-2 items-center text-sm ${
            success
              ? "bg-green-50 text-green-700"
              : "bg-red-50 text-red-700"
          }`}>
            {success ? <CheckCircle size={18} /> : <XCircle size={18} />}
            {message}
          </div>
        )}

        <button
          onClick={handleUpload}
          disabled={loading}
          className="w-full mt-6 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white py-3 rounded-lg font-semibold"
        >
          {loading ? "Uploading..." : "Upload & Schedule Emails"}
        </button>
      </div>
    </div>
  );
}
