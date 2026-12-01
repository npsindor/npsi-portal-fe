import React from "react";

// Last line of defence: a render error anywhere would otherwise unmount the whole app and leave a blank page.
// Shows a short message with a reload button instead (the app's own language, read from storage, as context may be gone).
export default class AppErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    let hi = false;
    try {
      hi = localStorage.getItem("pss_lang") === "hi";
    } catch {
      // storage blocked: English
    }
    return (
      <div role="alert" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", fontFamily: "Inter, system-ui, sans-serif" }}>
        <div style={{ maxWidth: 360 }}>
          <p style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>{hi ? "कुछ गड़बड़ हो गई" : "Something went wrong"}</p>
          <p style={{ fontSize: 14, color: "#52606D", marginBottom: 20 }}>
            {hi
              ? "पेज दोबारा लोड करें। यदि ब्राउज़र में अनुवाद (Translate) चालू है, तो उसे बंद करें — साइट पर हिंदी के लिए ऊपर का हिंदी बटन उपयोग करें।"
              : "Please reload the page. If your browser is translating this page, turn translation off — use the site's own हिंदी button for Hindi."}
          </p>
          <button type="button" onClick={() => window.location.reload()} style={{ padding: "10px 20px", borderRadius: 8, background: "#102A43", color: "#fff", fontWeight: 600, border: 0 }}>
            {hi ? "दोबारा लोड करें" : "Reload"}
          </button>
        </div>
      </div>
    );
  }
}
