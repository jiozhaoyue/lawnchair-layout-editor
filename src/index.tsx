import "bootstrap/dist/css/bootstrap.min.css";
import "@fortawesome/fontawesome-free/css/all.min.css";
import React from "react";
import ReactDOM from "react-dom";
import App from "./App";
import SiteFooter from "./components/SiteFooter";
import SiteHeader from "./components/SiteHeader";
import { I18nProvider } from "./i18n/I18nProvider";
import "./styles/main.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

ReactDOM.render(
  <I18nProvider>
    <SiteHeader />
    <App />
    <SiteFooter />
  </I18nProvider>,
  root,
);

