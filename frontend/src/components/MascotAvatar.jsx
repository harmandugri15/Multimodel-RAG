export default function MascotAvatar({ size = 112, mini = false }) {
  if (mini) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: "block" }}
      >
        <defs>
          <linearGradient id="miniBody" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#0F766E" />
          </linearGradient>
        </defs>
        <path
          d="M32 6L43 20L52 24L45 36L48 48L32 43L16 48L19 36L12 24L21 20L32 6Z"
          fill="url(#miniBody)"
        />
        <ellipse cx="26" cy="29" rx="3.2" ry="4" fill="#182221" />
        <ellipse cx="38" cy="29" rx="3.2" ry="4" fill="#182221" />
        <circle cx="27" cy="27.8" r="1.1" fill="#FFFFFF" />
        <circle cx="39" cy="27.8" r="1.1" fill="#FFFFFF" />
        <path d="M23 38C28 41 36 41 41 38L38 44C34 46 30 46 26 44L23 38Z" fill="#ECE8DF" />
      </svg>
    );
  }

  return (
    <div className="mascot-float">
      <svg
        width={size}
        height={size}
        viewBox="0 0 140 150"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="spriteGrad" x1="35" y1="10" x2="105" y2="125" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="55%" stopColor="#0F766E" />
            <stop offset="100%" stopColor="#115E59" />
          </linearGradient>
          <linearGradient id="scarfGrad" x1="45" y1="68" x2="95" y2="85" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F6F4EF" />
            <stop offset="100%" stopColor="#ECE8DF" />
          </linearGradient>
        </defs>

        <ellipse cx="70" cy="140" rx="26" ry="5" fill="rgba(15, 118, 110, 0.16)" />

        <path
          d="M78 106C94 108 104 118 96 127C90 133 78 131 74 125"
          stroke="url(#spriteGrad)"
          strokeWidth="8"
          strokeLinecap="round"
        />

        <path
          d="M52 80C40 84 31 78 27 72C24 68 29 64 34 67C39 70 46 72 52 72"
          fill="url(#spriteGrad)"
        />
        <path
          d="M88 80C100 84 109 78 113 72C116 68 111 64 106 67C101 70 94 72 88 72"
          fill="url(#spriteGrad)"
        />

        <path
          d="M54 74C50 92 52 108 58 116C61 120 66 118 67 111L70 100L73 111C74 118 79 120 82 116C88 108 90 92 86 74Z"
          fill="url(#spriteGrad)"
        />

        <path
          d="M49 68C59 75 81 75 91 68C93 74 88 82 70 84C52 82 47 74 49 68Z"
          fill="url(#scarfGrad)"
        />
        <path d="M78 76L88 90L77 92L72 80Z" fill="#ECE8DF" />

        <path
          d="M70 14L84 34L103 42L90 58L88 70C77 74 63 74 52 70L50 58L37 42L56 34L70 14Z"
          fill="url(#spriteGrad)"
        />

        <path d="M70 25L74 31L70 36L66 31Z" fill="#16A34A" />

        <ellipse cx="59" cy="52" rx="6.2" ry="7.4" fill="#182221" />
        <ellipse cx="81" cy="52" rx="6.2" ry="7.4" fill="#182221" />
        <circle cx="61" cy="49.5" r="2.2" fill="#FFFFFF" />
        <circle cx="83" cy="49.5" r="2.2" fill="#FFFFFF" />
      </svg>
    </div>
  );
}
