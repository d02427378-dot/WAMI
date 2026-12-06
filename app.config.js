require("dotenv/config");

module.exports = ({ config }) => {
  const plugins = (config.plugins || []).filter(
    plugin =>
      plugin !== "expo-splash-screen" &&
      !(Array.isArray(plugin) && plugin[0] === "expo-splash-screen")
  );

  plugins.push([
    "expo-splash-screen",
    {
      image: "./assets/splash.png",
      backgroundColor: "#0B1420",
      resizeMode: "contain",
      enableFullScreenImage_legacy: true
    }
  ]);

  return {
    ...config,
    plugins,
    extra: {
      ...(config.extra || {}),
      supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL || "",
      supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "",
      mapTileUrl: process.env.EXPO_PUBLIC_MAP_TILE_URL || ""
    }
  };
};