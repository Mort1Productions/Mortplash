import {useEffect,useState} from "react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LocaleProvider } from "./locale";
import {IntroGate} from "./royal-intro";
import "./royal-intro.css";
import Game from "./mortplash";
import TvScreen from "./tv-screen";
import "./styles.css";
import "./avatar-styles.css";
import "./matchup-styles.css";
import "./clean-styles.css";

function App(){const [path,setPath]=useState(location.pathname);useEffect(()=>{const update=()=>setPath(location.pathname);window.addEventListener("popstate",update);return()=>window.removeEventListener("popstate",update);},[]);return path.replace(/\/$/, "") === "/screen" ? <TvScreen /> : <Game initialHost={path.replace(/\/$/, "") === "/host"}/>;}

createRoot(document.getElementById("root")!).render(
  <StrictMode><LocaleProvider><IntroGate><App/></IntroGate></LocaleProvider></StrictMode>
);

import './reveal-styles.css';

import './question-flow-styles.css';

import './party-styles.css';

import './polish-styles.css';

import "./remix-styles.css";

import "./studio-styles.css";

import './animated-logo.css';

import './player-screen.css';
