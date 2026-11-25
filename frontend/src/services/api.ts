
import axios from "axios";

const api = axios.create({
  baseURL: "https://reachinbox-backend-62bo.onrender.com/",
  withCredentials: true,
});

export default api;
