// Mosaic · 共享 SVG sprite（导航与功能图标，配色取自 build/icon.png）
// 主窗口（index.html）与闹钟悬浮窗（alarm.html）都通过 mountSprite() 注入，避免两份内联副本。
export const SPRITE = `
  <svg class="ui-sprite" aria-hidden="true" focusable="false">
    <defs>
      <symbol id="ico-today" viewBox="0 0 24 24">
        <rect x="9.3" y="9.3" width="5.4" height="5.4" rx="1.5" fill="#ffa94d"/>
        <rect x="10.4" y="4.9" width="3.2" height="3.2" rx="1" fill="#ffd6a5"/>
        <rect x="10.4" y="15.9" width="3.2" height="3.2" rx="1" fill="#ffd6a5"/>
        <rect x="4.9" y="10.4" width="3.2" height="3.2" rx="1" fill="#ffd6a5"/>
        <rect x="15.9" y="10.4" width="3.2" height="3.2" rx="1" fill="#ffd6a5"/>
        <rect x="2.7" y="2.7" width="2.6" height="2.6" rx=".85" fill="#ff6b6b" transform="rotate(45 4 4)"/>
        <rect x="18.7" y="2.7" width="2.6" height="2.6" rx=".85" fill="#ff6b6b" transform="rotate(45 20 4)"/>
        <rect x="2.7" y="18.7" width="2.6" height="2.6" rx=".85" fill="#ff6b6b" transform="rotate(45 4 20)"/>
        <rect x="18.7" y="18.7" width="2.6" height="2.6" rx=".85" fill="#ff6b6b" transform="rotate(45 20 20)"/>
      </symbol>
      <symbol id="ico-calendar" viewBox="0 0 24 24">
        <rect x="4.4" y="1.4" width="1.7" height="3.6" rx=".85" fill="#ffd6a5"/>
        <rect x="13.4" y="1.4" width="1.7" height="3.6" rx=".85" fill="#ffd6a5"/>
        <rect x="3.55" y="3.55" width="3.4" height="3.4" rx=".95" fill="#ff6b6b"/>
        <rect x="8.05" y="3.55" width="3.4" height="3.4" rx=".95" fill="#ffa94d"/>
        <rect x="12.55" y="3.55" width="3.4" height="3.4" rx=".95" fill="#ff6b6b"/>
        <rect x="17.05" y="3.55" width="3.4" height="3.4" rx=".95" fill="#ffa94d"/>
        <rect x="3.55" y="8.05" width="3.4" height="3.4" rx=".95" fill="#a29bfe"/>
        <rect x="8.05" y="8.05" width="3.4" height="3.4" rx=".95" fill="#a29bfe"/>
        <rect x="12.55" y="8.05" width="3.4" height="3.4" rx=".95" fill="#a29bfe"/>
        <rect x="17.05" y="8.05" width="3.4" height="3.4" rx=".95" fill="#a29bfe"/>
        <rect x="3.55" y="12.55" width="3.4" height="3.4" rx=".95" fill="#a29bfe"/>
        <rect x="8.05" y="12.55" width="3.4" height="3.4" rx=".95" fill="#a29bfe"/>
        <rect x="12.55" y="12.55" width="3.4" height="3.4" rx=".95" fill="#2ecc71"/>
        <rect x="17.05" y="12.55" width="3.4" height="3.4" rx=".95" fill="#a29bfe"/>
        <rect x="3.55" y="17.05" width="3.4" height="3.4" rx=".95" fill="#a29bfe"/>
        <rect x="8.05" y="17.05" width="3.4" height="3.4" rx=".95" fill="#a29bfe"/>
        <rect x="12.55" y="17.05" width="3.4" height="3.4" rx=".95" fill="#a29bfe"/>
        <rect x="17.05" y="17.05" width="3.4" height="3.4" rx=".95" fill="#a29bfe"/>
      </symbol>
      <symbol id="ico-goals" viewBox="0 0 24 24">
        <rect x="1.8" y="1.8" width="3.2" height="3.2" rx=".9" fill="#6c5ce7"/>
        <rect x="6.1" y="1.8" width="3.2" height="3.2" rx=".9" fill="#a29bfe"/>
        <rect x="10.4" y="1.8" width="3.2" height="3.2" rx=".9" fill="#6c5ce7"/>
        <rect x="14.7" y="1.8" width="3.2" height="3.2" rx=".9" fill="#a29bfe"/>
        <rect x="19" y="1.8" width="3.2" height="3.2" rx=".9" fill="#6c5ce7"/>
        <rect x="1.8" y="6.1" width="3.2" height="3.2" rx=".9" fill="#a29bfe"/>
        <rect x="6.1" y="6.1" width="3.2" height="3.2" rx=".9" fill="#ff6b6b"/>
        <rect x="10.4" y="6.1" width="3.2" height="3.2" rx=".9" fill="#ff6b6b"/>
        <rect x="14.7" y="6.1" width="3.2" height="3.2" rx=".9" fill="#ff6b6b"/>
        <rect x="19" y="6.1" width="3.2" height="3.2" rx=".9" fill="#a29bfe"/>
        <rect x="1.8" y="10.4" width="3.2" height="3.2" rx=".9" fill="#6c5ce7"/>
        <rect x="6.1" y="10.4" width="3.2" height="3.2" rx=".9" fill="#ff6b6b"/>
        <rect x="10.4" y="10.4" width="3.2" height="3.2" rx=".9" fill="#ffa94d"/>
        <rect x="14.7" y="10.4" width="3.2" height="3.2" rx=".9" fill="#ff6b6b"/>
        <rect x="19" y="10.4" width="3.2" height="3.2" rx=".9" fill="#6c5ce7"/>
        <rect x="1.8" y="14.7" width="3.2" height="3.2" rx=".9" fill="#a29bfe"/>
        <rect x="6.1" y="14.7" width="3.2" height="3.2" rx=".9" fill="#ff6b6b"/>
        <rect x="10.4" y="14.7" width="3.2" height="3.2" rx=".9" fill="#ff6b6b"/>
        <rect x="14.7" y="14.7" width="3.2" height="3.2" rx=".9" fill="#ff6b6b"/>
        <rect x="19" y="14.7" width="3.2" height="3.2" rx=".9" fill="#a29bfe"/>
        <rect x="1.8" y="19" width="3.2" height="3.2" rx=".9" fill="#6c5ce7"/>
        <rect x="6.1" y="19" width="3.2" height="3.2" rx=".9" fill="#a29bfe"/>
        <rect x="10.4" y="19" width="3.2" height="3.2" rx=".9" fill="#6c5ce7"/>
        <rect x="14.7" y="19" width="3.2" height="3.2" rx=".9" fill="#a29bfe"/>
        <rect x="19" y="19" width="3.2" height="3.2" rx=".9" fill="#6c5ce7"/>
      </symbol>
      <symbol id="ico-mood" viewBox="0 0 24 24">
        <rect x="4.75" y="3.225" width="2.3" height="2.3" rx=".7" fill="#ffd6a5"/>
        <rect x="7.8" y="3.225" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="13.9" y="3.225" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="16.95" y="3.225" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="1.7" y="6.275" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="4.75" y="6.275" width="2.3" height="2.3" rx=".7" fill="#ffd6a5"/>
        <rect x="7.8" y="6.275" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="10.85" y="6.275" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="13.9" y="6.275" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="16.95" y="6.275" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="20" y="6.275" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="1.7" y="9.325" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="4.75" y="9.325" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="7.8" y="9.325" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="10.85" y="9.325" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="13.9" y="9.325" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="16.95" y="9.325" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="20" y="9.325" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="4.75" y="12.375" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="7.8" y="12.375" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="10.85" y="12.375" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="13.9" y="12.375" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="16.95" y="12.375" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="7.8" y="15.425" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="10.85" y="15.425" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="13.9" y="15.425" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
        <rect x="10.85" y="18.475" width="2.3" height="2.3" rx=".7" fill="#ff6b6b"/>
      </symbol>
      <symbol id="ico-stats" viewBox="0 0 24 24">
        <rect x="5.6" y="12.5" width="3.6" height="3.6" rx="1" fill="#4d96ff"/>
        <rect x="5.6" y="17.1" width="3.6" height="3.6" rx="1" fill="#74b9ff"/>
        <rect x="10.2" y="3.3" width="3.6" height="3.6" rx="1" fill="#2ecc71"/>
        <rect x="10.2" y="7.9" width="3.6" height="3.6" rx="1" fill="#55efc4"/>
        <rect x="10.2" y="12.5" width="3.6" height="3.6" rx="1" fill="#2ecc71"/>
        <rect x="10.2" y="17.1" width="3.6" height="3.6" rx="1" fill="#55efc4"/>
        <rect x="14.8" y="7.9" width="3.6" height="3.6" rx="1" fill="#ffa94d"/>
        <rect x="14.8" y="12.5" width="3.6" height="3.6" rx="1" fill="#ffd6a5"/>
        <rect x="14.8" y="17.1" width="3.6" height="3.6" rx="1" fill="#ffa94d"/>
      </symbol>
      <symbol id="ico-trophy" viewBox="0 0 24 24">
        <rect x="5" y="2.6" width="4.4" height="2.7" rx=".9" fill="#ffa94d"/>
        <rect x="9.7" y="2.6" width="4.4" height="2.7" rx=".9" fill="#ffd6a5"/>
        <rect x="14.4" y="2.6" width="4.4" height="2.7" rx=".9" fill="#ffa94d"/>
        <rect x="5.8" y="5.6" width="4.2" height="2.7" rx=".9" fill="#ffa94d"/>
        <rect x="10.3" y="5.6" width="3.4" height="2.7" rx=".9" fill="#ff6b6b"/>
        <rect x="14" y="5.6" width="4.2" height="2.7" rx=".9" fill="#ffa94d"/>
        <rect x="7" y="8.6" width="3.2" height="2.5" rx=".85" fill="#ffa94d"/>
        <rect x="10.5" y="8.6" width="2.8" height="2.5" rx=".85" fill="#ffd6a5"/>
        <rect x="13.6" y="8.6" width="3.2" height="2.5" rx=".85" fill="#ffa94d"/>
        <rect x="9.15" y="11.4" width="2.7" height="2.3" rx=".8" fill="#f39c2b"/>
        <rect x="12" y="11.4" width="2.7" height="2.3" rx=".8" fill="#ffd6a5"/>
        <rect x="2.4" y="4.8" width="2.5" height="2.4" rx=".85" fill="#ffd6a5"/>
        <rect x="1.6" y="7.1" width="2.3" height="2.5" rx=".85" fill="#ffa94d"/>
        <rect x="2.3" y="9.5" width="2.4" height="2.2" rx=".8" fill="#ffd6a5"/>
        <rect x="4.8" y="9.5" width="1.9" height="2.2" rx=".75" fill="#ffa94d"/>
        <rect x="19.1" y="4.8" width="2.5" height="2.4" rx=".85" fill="#ffd6a5"/>
        <rect x="20.1" y="7.1" width="2.3" height="2.5" rx=".85" fill="#ffa94d"/>
        <rect x="19.3" y="9.5" width="2.4" height="2.2" rx=".8" fill="#ffd6a5"/>
        <rect x="17.3" y="9.5" width="1.9" height="2.2" rx=".75" fill="#ffa94d"/>
        <rect x="10.6" y="14" width="2.8" height="2.6" rx=".85" fill="#ffa94d"/>
        <rect x="6.6" y="16.9" width="3.2" height="2.6" rx=".85" fill="#ffd6a5"/>
        <rect x="10.1" y="16.9" width="3.6" height="2.6" rx=".85" fill="#ffa94d"/>
        <rect x="14" y="16.9" width="3.2" height="2.6" rx=".85" fill="#ffd6a5"/>
        <rect x="4.6" y="19.8" width="4.4" height="2.4" rx=".85" fill="#ffa94d"/>
        <rect x="9.3" y="19.8" width="5.4" height="2.4" rx=".85" fill="#ffd6a5"/>
        <rect x="15" y="19.8" width="4.4" height="2.4" rx=".85" fill="#ffa94d"/>
      </symbol>
      <!-- 里程碑小徽标专用：双耳金杯像素砖（12×12 与 #ico-bell 同 1.7/2.0 砖规格，纯金橙光影 + 负空间把手孔与细杯柄） -->
      <symbol id="ico-trophy-pixel" viewBox="0 0 24 24">
        <rect x="4.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="8.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="10.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="12.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="14.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="16.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="18.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="0.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="4.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="8.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="10.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="12.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="14.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="16.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="18.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="22.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="0.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="4.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="8.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="10.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="12.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="14.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="16.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="18.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="22.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="0.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="2.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="4.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="8.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="10.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="12.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="14.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="16.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="18.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="20.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="22.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="6.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="8.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="10.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="12.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="14.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="16.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="10.15" y="12.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="12.15" y="12.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="10.15" y="14.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="12.15" y="14.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="8.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="10.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="12.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="14.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="4.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="8.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="10.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="12.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="14.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="16.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="18.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="4.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="6.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="8.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="10.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="12.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="14.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="16.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="18.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
      </symbol>
      <!-- 「目标达成」胶囊专属隆重勋章：红金 V 字绶带 + 八角金奖章 + 奶油五角星（80 块统一像素砖） -->
      <symbol id="ico-medal-ceremony" viewBox="0 0 24 24">
        <rect x="2.15" y="0.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="4.15" y="0.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="0.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="16.15" y="0.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="18.15" y="0.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="20.15" y="0.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="2.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="4.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="16.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="18.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="20.15" y="2.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="4.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="6.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="8.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="14.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="16.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="18.15" y="4.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="6.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="8.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="10.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="12.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="14.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="16.15" y="6.15" width="1.7" height="1.7" rx=".4" fill="#ff6b6b"/>
        <rect x="6.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="8.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="10.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="12.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="14.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="16.15" y="8.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="4.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="8.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="10.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="12.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="14.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="16.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="18.15" y="10.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="4.15" y="12.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="12.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="8.15" y="12.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="10.15" y="12.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="12.15" y="12.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="14.15" y="12.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="16.15" y="12.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="18.15" y="12.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="4.15" y="14.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="14.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="8.15" y="14.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="10.15" y="14.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="12.15" y="14.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="14.15" y="14.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="16.15" y="14.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="18.15" y="14.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="4.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="8.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="10.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="12.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="14.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="16.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="18.15" y="16.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="4.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffd6a5"/>
        <rect x="6.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="8.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="10.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="12.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="14.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#fff6e5"/>
        <rect x="16.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#ffa94d"/>
        <rect x="18.15" y="18.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="6.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="8.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="10.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="12.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="14.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="16.15" y="20.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="8.15" y="22.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="10.15" y="22.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="12.15" y="22.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
        <rect x="14.15" y="22.15" width="1.7" height="1.7" rx=".4" fill="#f39c2b"/>
      </symbol>
      
      <!-- 闹钟提醒铃铛：70 块圆角马赛克砖 -->
      <symbol id="ico-bell" viewBox="0 0 24 24"><rect x="10.15" y="0.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="12.15" y="0.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="8.15" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="10.15" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="12.15" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="14.15" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="6.15" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="8.15" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="10.15" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="12.15" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="14.15" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="16.15" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="4.15" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="6.15" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="8.15" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="10.15" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="12.15" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="14.15" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="16.15" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="18.15" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="4.15" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="6.15" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="8.15" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="10.15" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="12.15" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="14.15" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="16.15" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="18.15" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="4.15" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="6.15" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="8.15" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="10.15" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="12.15" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="14.15" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="16.15" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="18.15" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="2.15" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="4.15" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="6.15" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="8.15" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="10.15" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="12.15" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="14.15" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="16.15" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="18.15" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="20.15" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="2.15" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="4.15" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="6.15" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="8.15" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="10.15" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="12.15" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="14.15" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="16.15" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ffc078"/><rect x="18.15" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="20.15" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="0.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="2.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="4.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="6.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#ffa94d"/><rect x="8.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="10.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="12.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="14.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="16.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="18.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="20.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="22.15" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#f08c00"/><rect x="10.15" y="18.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="12.15" y="18.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/></symbol>
      <!-- 删除操作图标：珊瑚红像素垃圾桶（75 块圆角砖，与 ico-bell / ico-trophy-pixel 同砖规格） -->
      <symbol id="ico-trash-pixel" viewBox="0 0 24 24"><rect x="8.00" y="0.15" width="1.7" height="1.7" rx="0.4" fill="#ffb3b3"/><rect x="10.00" y="0.15" width="1.7" height="1.7" rx="0.4" fill="#ffb3b3"/><rect x="12.00" y="0.15" width="1.7" height="1.7" rx="0.4" fill="#ffb3b3"/><rect x="2.00" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="4.00" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="6.00" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="8.00" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="10.00" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="12.00" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="14.00" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="16.00" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="18.00" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="20.00" y="2.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="4.00" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffc2c2"/><rect x="6.00" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffc2c2"/><rect x="8.00" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffc2c2"/><rect x="10.00" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffc2c2"/><rect x="12.00" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffc2c2"/><rect x="14.00" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffc2c2"/><rect x="16.00" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffc2c2"/><rect x="18.00" y="4.15" width="1.7" height="1.7" rx="0.4" fill="#ffc2c2"/><rect x="4.00" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="6.00" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="8.00" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="10.00" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ff8585"/><rect x="12.00" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="14.00" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="16.00" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="18.00" y="6.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="4.00" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="6.00" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="8.00" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="10.00" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ff8585"/><rect x="12.00" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="14.00" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="16.00" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="18.00" y="8.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="4.00" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="6.00" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="8.00" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="10.00" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ff8585"/><rect x="12.00" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="14.00" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="16.00" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="18.00" y="10.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="4.00" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="6.00" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="8.00" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="10.00" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ff8585"/><rect x="12.00" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="14.00" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="16.00" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="18.00" y="12.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="4.00" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="6.00" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="8.00" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="10.00" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ff8585"/><rect x="12.00" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="14.00" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="16.00" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="18.00" y="14.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="4.00" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="6.00" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="8.00" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="10.00" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#ff8585"/><rect x="12.00" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="14.00" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#d63b46"/><rect x="16.00" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#ff6b6b"/><rect x="18.00" y="16.15" width="1.7" height="1.7" rx="0.4" fill="#ff8787"/><rect x="6.00" y="18.15" width="1.7" height="1.7" rx="0.4" fill="#f25555"/><rect x="8.00" y="18.15" width="1.7" height="1.7" rx="0.4" fill="#b8323c"/><rect x="10.00" y="18.15" width="1.7" height="1.7" rx="0.4" fill="#f25555"/><rect x="12.00" y="18.15" width="1.7" height="1.7" rx="0.4" fill="#f25555"/><rect x="14.00" y="18.15" width="1.7" height="1.7" rx="0.4" fill="#b8323c"/><rect x="16.00" y="18.15" width="1.7" height="1.7" rx="0.4" fill="#f25555"/></symbol>
      <!-- 像素闹钟图标：16×16 网格像素画，硬边 crispEdges，V 字指针 -->
      <symbol id="ico-clock-pixel" viewBox="0 0 64 64" shape-rendering="crispEdges"><path d="M12 0h4v4h-4zM40 0h4v4h-4zM8 4h4v4h-4zM12 4h4v4h-4zM36 4h4v4h-4zM40 4h4v4h-4z" fill="#ffd8a8"/><path d="M16 0h4v4h-4zM20 0h4v4h-4zM44 0h4v4h-4zM48 0h4v4h-4zM16 4h4v4h-4zM20 4h4v4h-4zM24 4h4v4h-4zM44 4h4v4h-4zM48 4h4v4h-4zM52 4h4v4h-4z" fill="#ffa94d"/><path d="M12 8h4v4h-4zM16 8h4v4h-4zM20 8h4v4h-4zM40 8h4v4h-4zM44 8h4v4h-4zM48 8h4v4h-4zM52 20h4v4h-4zM52 24h4v4h-4zM52 28h4v4h-4zM52 32h4v4h-4zM52 36h4v4h-4zM52 40h4v4h-4zM52 44h4v4h-4zM8 48h4v4h-4zM52 48h4v4h-4zM12 52h4v4h-4zM48 52h4v4h-4zM20 56h4v4h-4zM24 56h4v4h-4zM28 56h4v4h-4zM32 56h4v4h-4zM36 56h4v4h-4zM40 56h4v4h-4z" fill="#4834d4"/><path d="M20 12h4v4h-4zM24 12h4v4h-4zM28 12h4v4h-4zM32 12h4v4h-4zM36 12h4v4h-4zM40 12h4v4h-4zM12 16h4v4h-4zM48 16h4v4h-4zM8 20h4v4h-4zM8 24h4v4h-4zM8 28h4v4h-4zM8 32h4v4h-4zM8 36h4v4h-4zM8 40h4v4h-4zM8 44h4v4h-4z" fill="#a29bfe"/><path d="M16 16h4v4h-4zM20 16h4v4h-4zM24 16h4v4h-4zM36 16h4v4h-4zM40 16h4v4h-4zM44 16h4v4h-4zM12 20h4v4h-4zM16 20h4v4h-4zM24 20h4v4h-4zM28 20h4v4h-4zM32 20h4v4h-4zM36 20h4v4h-4zM44 20h4v4h-4zM48 20h4v4h-4zM12 24h4v4h-4zM16 24h4v4h-4zM28 24h4v4h-4zM32 24h4v4h-4zM44 24h4v4h-4zM48 24h4v4h-4zM12 28h4v4h-4zM16 28h4v4h-4zM20 28h4v4h-4zM40 28h4v4h-4zM44 28h4v4h-4zM48 28h4v4h-4zM12 32h4v4h-4zM20 32h4v4h-4zM24 32h4v4h-4zM36 32h4v4h-4zM40 32h4v4h-4zM48 32h4v4h-4zM12 36h4v4h-4zM16 36h4v4h-4zM20 36h4v4h-4zM24 36h4v4h-4zM36 36h4v4h-4zM40 36h4v4h-4zM44 36h4v4h-4zM48 36h4v4h-4zM12 40h4v4h-4zM24 40h4v4h-4zM28 40h4v4h-4zM32 40h4v4h-4zM36 40h4v4h-4zM48 40h4v4h-4zM12 44h4v4h-4zM16 44h4v4h-4zM20 44h4v4h-4zM24 44h4v4h-4zM28 44h4v4h-4zM32 44h4v4h-4zM36 44h4v4h-4zM40 44h4v4h-4zM44 44h4v4h-4zM48 44h4v4h-4zM12 48h4v4h-4zM16 48h4v4h-4zM20 48h4v4h-4zM24 48h4v4h-4zM28 48h4v4h-4zM32 48h4v4h-4zM36 48h4v4h-4zM40 48h4v4h-4zM44 48h4v4h-4zM48 48h4v4h-4z" fill="#fff7e8"/><path d="M28 16h4v4h-4zM32 16h4v4h-4zM16 32h4v4h-4zM44 32h4v4h-4zM28 52h4v4h-4zM32 52h4v4h-4z" fill="#8f83f5"/><path d="M20 20h4v4h-4zM40 20h4v4h-4zM20 24h4v4h-4zM24 24h4v4h-4zM36 24h4v4h-4zM40 24h4v4h-4zM24 28h4v4h-4zM28 28h4v4h-4zM32 28h4v4h-4zM36 28h4v4h-4zM28 32h4v4h-4zM32 32h4v4h-4zM28 36h4v4h-4zM32 36h4v4h-4zM12 60h4v4h-4zM16 60h4v4h-4zM44 60h4v4h-4zM48 60h4v4h-4z" fill="#ff6b6b"/><path d="M16 40h4v4h-4zM20 40h4v4h-4zM40 40h4v4h-4zM44 40h4v4h-4z" fill="#ffc9c2"/><path d="M16 52h4v4h-4zM20 52h4v4h-4zM24 52h4v4h-4zM36 52h4v4h-4zM40 52h4v4h-4zM44 52h4v4h-4z" fill="#f3e3c3"/></symbol>
      <!-- 设置图标：三排马赛克滑杆 + 橙/紫/绿三枚彩砖滑块 -->
      <symbol id="ico-settings" viewBox="0 0 24 24">
        <rect x="1" y="2.4" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="4.7" y="2.4" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="8.4" y="2.4" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="12.1" y="2.4" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="15.8" y="2.4" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="19.5" y="2.4" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="1" y="9.9" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="4.7" y="9.9" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="8.4" y="9.9" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="12.1" y="9.9" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="15.8" y="9.9" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="19.5" y="9.9" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="1" y="17.4" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="4.7" y="17.4" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="8.4" y="17.4" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="12.1" y="17.4" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="15.8" y="17.4" width="3" height="3" rx=".9" fill="#5a6283"/><rect x="19.5" y="17.4" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="12.1" y=".55" width="6.7" height="6.7" rx="2" fill="#ffa94d"/>
        <rect x="1" y="8.05" width="6.7" height="6.7" rx="2" fill="#a29bfe"/>
        <rect x="8.4" y="15.55" width="6.7" height="6.7" rx="2" fill="#2ecc71"/>
      </symbol>
      <!-- 侧栏搜索入口：石板灰砖圆环 + 顶部浅紫点缀 + 紫砖手柄（与 ico-settings 同砖语言） -->
      <symbol id="ico-search-brick" viewBox="0 0 24 24">
        <rect x="4.25" y="1" width="2.95" height="2.95" rx=".85" fill="#5a6283"/>
        <rect x="7.5" y="1" width="2.95" height="2.95" rx=".85" fill="#a29bfe"/>
        <rect x="10.75" y="1" width="2.95" height="2.95" rx=".85" fill="#5a6283"/>
        <rect x="1" y="4.25" width="2.95" height="2.95" rx=".85" fill="#5a6283"/>
        <rect x="14" y="4.25" width="2.95" height="2.95" rx=".85" fill="#5a6283"/>
        <rect x="1" y="7.5" width="2.95" height="2.95" rx=".85" fill="#5a6283"/>
        <rect x="14" y="7.5" width="2.95" height="2.95" rx=".85" fill="#5a6283"/>
        <rect x="1" y="10.75" width="2.95" height="2.95" rx=".85" fill="#5a6283"/>
        <rect x="14" y="10.75" width="2.95" height="2.95" rx=".85" fill="#5a6283"/>
        <rect x="4.25" y="14" width="2.95" height="2.95" rx=".85" fill="#5a6283"/>
        <rect x="7.5" y="14" width="2.95" height="2.95" rx=".85" fill="#5a6283"/>
        <rect x="10.75" y="14" width="2.95" height="2.95" rx=".85" fill="#5a6283"/>
        <rect x="14" y="14" width="2.95" height="2.95" rx=".85" fill="#6c5ce7"/>
        <rect x="17.25" y="17.25" width="2.95" height="2.95" rx=".85" fill="#7c6ff0"/>
        <rect x="20.5" y="20.5" width="2.95" height="2.95" rx=".85" fill="#a29bfe"/>
      </symbol>
      <!-- 侧栏回收站入口：浅珊瑚提手 + 珊瑚盖子 + 石板灰桶身 -->
      <symbol id="ico-trash-brick" viewBox="0 0 24 24">
        <rect x="8.6" y="1.8" width="3" height="3" rx=".9" fill="#ffb3b3"/>
        <rect x="11.9" y="1.8" width="3" height="3" rx=".9" fill="#ffb3b3"/>
        <rect x="2" y="5" width="3" height="3" rx=".9" fill="#ff8787"/>
        <rect x="5.3" y="5" width="3" height="3" rx=".9" fill="#ff6b6b"/>
        <rect x="8.6" y="5" width="3" height="3" rx=".9" fill="#ff6b6b"/>
        <rect x="11.9" y="5" width="3" height="3" rx=".9" fill="#ff6b6b"/>
        <rect x="15.2" y="5" width="3" height="3" rx=".9" fill="#ff6b6b"/>
        <rect x="18.5" y="5" width="3" height="3" rx=".9" fill="#ff8787"/>
        <rect x="5.3" y="8.3" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="8.6" y="8.3" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="11.9" y="8.3" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="15.2" y="8.3" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="5.3" y="11.6" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="8.6" y="11.6" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="11.9" y="11.6" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="15.2" y="11.6" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="5.3" y="14.9" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="8.6" y="14.9" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="11.9" y="14.9" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="15.2" y="14.9" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="5.3" y="18.2" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="8.6" y="18.2" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="11.9" y="18.2" width="3" height="3" rx=".9" fill="#5a6283"/>
        <rect x="15.2" y="18.2" width="3" height="3" rx=".9" fill="#5a6283"/>
      </symbol>
    </defs>
  </svg>
`;

// 把 sprite 作为 body 的第一个子元素注入（只注入一次；#ico-* 引用即可生效）
export function mountSprite() {
  if (document.querySelector('.ui-sprite')) return;
  const host = document.createElement('div');
  host.innerHTML = SPRITE.trim();
  const svg = host.firstElementChild;
  if (!svg) return;
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  document.body.insertBefore(svg, document.body.firstChild);
}
