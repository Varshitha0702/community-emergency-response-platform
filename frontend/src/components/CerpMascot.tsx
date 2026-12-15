import React from 'react';

interface CerpMascotProps {
  className?: string;
}

export const CerpMascot: React.FC<CerpMascotProps> = ({ className = '' }) => {
  return (
    <div className={`relative w-full max-w-lg mx-auto flex items-center justify-center ${className}`}>
      {/* Standalone Emergency Response Mascot & Vehicle Illustration */}
      <div className="relative z-10 animate-cerp-ride w-full max-w-[340px] sm:max-w-[400px] lg:max-w-[440px] filter drop-shadow-xl select-none">
        <svg
          viewBox="0 0 420 330"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-auto"
          aria-label="ResQ - Community Emergency Response Mascot rushing to assist residents on a rescue vehicle"
        >
          <defs>
            {/* Gradients */}
            <linearGradient id="scooterBodyGrad" x1="120" y1="160" x2="310" y2="270" gradientUnits="userSpaceOnUse">
              <stop stopColor="#EF4444" />
              <stop offset="0.6" stopColor="#DC2626" />
              <stop offset="1" stopColor="#991B1B" />
            </linearGradient>

            <linearGradient id="scooterWhiteGrad" x1="180" y1="170" x2="180" y2="280" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" />
              <stop offset="1" stopColor="#F1F5F9" />
            </linearGradient>

            <linearGradient id="pupFurGrad" x1="188" y1="60" x2="188" y2="220" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" />
              <stop offset="0.6" stopColor="#FFFDF9" />
              <stop offset="1" stopColor="#F5EFE6" />
            </linearGradient>

            <linearGradient id="pupFarFurGrad" x1="188" y1="60" x2="188" y2="220" gradientUnits="userSpaceOnUse">
              <stop stopColor="#E2E8F0" />
              <stop offset="0.7" stopColor="#CBD5E1" />
              <stop offset="1" stopColor="#94A3B8" />
            </linearGradient>

            <linearGradient id="pupHelmetGrad" x1="188" y1="36" x2="188" y2="85" gradientUnits="userSpaceOnUse">
              <stop stopColor="#EF4444" />
              <stop offset="0.7" stopColor="#DC2626" />
              <stop offset="1" stopColor="#B91C1C" />
            </linearGradient>

            <linearGradient id="pupVestGrad" x1="170" y1="135" x2="230" y2="215" gradientUnits="userSpaceOnUse">
              <stop stopColor="#EF4444" />
              <stop offset="0.75" stopColor="#DC2626" />
              <stop offset="1" stopColor="#991B1B" />
            </linearGradient>

            <linearGradient id="rescuePantsGrad" x1="170" y1="190" x2="225" y2="260" gradientUnits="userSpaceOnUse">
              <stop stopColor="#334155" />
              <stop offset="0.6" stopColor="#1E293B" />
              <stop offset="1" stopColor="#0F172A" />
            </linearGradient>

            <linearGradient id="farPantsGrad" x1="150" y1="190" x2="210" y2="260" gradientUnits="userSpaceOnUse">
              <stop stopColor="#1E293B" />
              <stop offset="1" stopColor="#0F172A" />
            </linearGradient>

            <linearGradient id="rescueBootGrad" x1="165" y1="245" x2="195" y2="265" gradientUnits="userSpaceOnUse">
              <stop stopColor="#DC2626" />
              <stop offset="0.5" stopColor="#B91C1C" />
              <stop offset="1" stopColor="#991B1B" />
            </linearGradient>

            <linearGradient id="farBootGrad" x1="145" y1="245" x2="170" y2="265" gradientUnits="userSpaceOnUse">
              <stop stopColor="#991B1B" />
              <stop offset="1" stopColor="#7F1D1D" />
            </linearGradient>

            <linearGradient id="tireGrad" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#334155" />
              <stop offset="0.5" stopColor="#1E293B" />
              <stop offset="1" stopColor="#0F172A" />
            </linearGradient>

            <linearGradient id="rimGrad" x1="0" y1="0" x2="1" y2="1">
              <stop stopColor="#E2E8F0" />
              <stop offset="0.5" stopColor="#94A3B8" />
              <stop offset="1" stopColor="#64748B" />
            </linearGradient>

            <radialGradient id="vehicleBeaconGlow" cx="50%" cy="50%" r="50%">
              <stop stopColor="#FDE047" stopOpacity="0.9" />
              <stop offset="0.5" stopColor="#EF4444" stopOpacity="0.5" />
              <stop offset="1" stopColor="#DC2626" stopOpacity="0" />
            </radialGradient>

            <filter id="softShadow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="4" stdDeviation="4" floodOpacity="0.16" />
            </filter>
          </defs>

          {/* ================= 1. GROUND SHADOW & MOTION STREAKS ================= */}
          {/* Ground Shadow underneath the vehicle */}
          <ellipse cx="205" cy="305" rx="145" ry="10" fill="#0F172A" fillOpacity="0.16" />

          {/* Wind / Speed Streaks behind vehicle */}
          <g className="animate-cerp-wind">
            <path d="M 335 205 L 385 205" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" opacity="0.6" />
            <path d="M 345 220 L 405 220" stroke="#DC2626" strokeWidth="2" strokeLinecap="round" opacity="0.45" />
            <path d="M 330 240 L 395 240" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
            <path d="M 340 270 L 390 270" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" opacity="0.4" />
          </g>

          {/* ================= 2. VEHICLE: REAR WHEEL ================= */}
          <g filter="url(#softShadow)">
            {/* Rear Tire */}
            <circle cx="295" cy="265" r="28" fill="url(#tireGrad)" stroke="#475569" strokeWidth="2" />
            {/* Inner Rim */}
            <circle cx="295" cy="265" r="18" fill="url(#rimGrad)" stroke="#334155" strokeWidth="1.5" />
            {/* Hub Cap with Medical Red Accent */}
            <circle cx="295" cy="265" r="7" fill="#DC2626" />
            <circle cx="295" cy="265" r="2.5" fill="#FFFFFF" />
            {/* Spokes */}
            <line x1="295" y1="247" x2="295" y2="283" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="277" y1="265" x2="313" y2="265" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
          </g>
          {/* Rear Mudguard */}
          <path
            d="M 270 252 C 275 235, 308 235, 322 250"
            stroke="#DC2626"
            strokeWidth="6"
            strokeLinecap="round"
          />

          {/* ================= 3. VEHICLE: REAR UTILITY TRUNK ================= */}
          <g filter="url(#softShadow)">
            {/* Rear Box Trunk (White Emergency Carrier) */}
            <rect x="252" y="170" width="64" height="54" rx="10" fill="url(#scooterWhiteGrad)" stroke="#CBD5E1" strokeWidth="2" />
            {/* Red Reflective Accent Band */}
            <path d="M 252 196 L 316 196" stroke="#DC2626" strokeWidth="8" />
            {/* Trunk Lock Latch */}
            <rect x="253" y="194" width="4" height="6" rx="1" fill="#64748B" />

            {/* Emergency Vehicle Beacon Light Pole */}
            <path d="M 305 170 L 305 138" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
            {/* Flashing Amber Emergency Beacon atop Trunk */}
            <g className="animate-cerp-beacon">
              <circle cx="305" cy="132" r="9" fill="url(#vehicleBeaconGlow)" />
            </g>
            <rect x="301" y="136" width="8" height="4" rx="1" fill="#334155" />
            <ellipse cx="305" cy="131" rx="4" ry="5" fill="#FDE047" stroke="#F59E0B" strokeWidth="1" />
          </g>

          {/* ================= 4. FAR LEG (RIGHT LEG) & RESCUE BOOT ================= */}
          {/* Far Leg in matching rescue trousers extending naturally from hip to footboard */}
          <g>
            {/* Far Thigh & Knee (Proportionate, chubby and fully dressed) */}
            <path
              d="M 218 190 C 206 192, 186 206, 174 220 C 166 228, 156 242, 152 256 L 168 256 C 172 244, 180 234, 188 226 C 198 214, 214 204, 222 196 Z"
              fill="url(#farPantsGrad)"
              stroke="#0F172A"
              strokeWidth="1.5"
            />
            {/* Far Trouser Cuff */}
            <line x1="152" y1="256" x2="168" y2="256" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" />

            {/* Far Rescue Boot resting flat on the foot deck */}
            <path
              d="M 142 256 C 142 250, 152 248, 166 250 L 168 258 C 168 263, 160 264, 150 264 C 144 264, 142 261, 142 256 Z"
              fill="url(#farBootGrad)"
              stroke="#0F172A"
              strokeWidth="1.5"
            />
            {/* Far Boot White Tread Sole */}
            <path d="M 141 263 L 169 263 C 169 266, 141 266, 141 263 Z" fill="#E2E8F0" />
          </g>

          {/* ================= 5. VEHICLE: CHASSIS & SEAT ================= */}
          {/* Scooter Foot Deck Platform */}
          <path
            d="M 118 264 L 275 264 C 282 264, 286 268, 284 274 L 280 278 C 278 280, 272 280, 268 280 L 114 280 C 108 280, 104 274, 108 268 Z"
            fill="#1E293B"
            stroke="#334155"
            strokeWidth="1.5"
          />
          {/* Deck Reflective Yellow Safety Stripe */}
          <path d="M 122 274 L 270 274" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" />

          {/* Seat Support Column */}
          <path d="M 218 226 L 224 264 L 248 264 L 244 226 Z" fill="#991B1B" stroke="#7F1D1D" strokeWidth="1" />
          {/* Ergonomic Seat Cushion comfortably under ResQ's bottom */}
          <path
            d="M 194 210 C 194 204, 206 202, 224 204 L 254 206 C 262 206, 266 212, 264 218 C 261 222, 254 224, 244 224 L 204 224 C 196 224, 194 218, 194 210 Z"
            fill="#0F172A"
            stroke="#334155"
            strokeWidth="2"
          />

          {/* ================= 6. RESQ: FAR EAR (RIGHT FLOPPY EAR) ================= */}
          <g>
            <path
              d="M 166 70 C 154 64, 142 70, 138 82 C 134 94, 142 104, 152 101 C 160 99, 166 90, 168 78 Z"
              fill="url(#pupFarFurGrad)"
              stroke="#94A3B8"
              strokeWidth="1.5"
            />
          </g>

          {/* ================= 7. RESQ: FAR ARM & PAW (ON RIGHT HANDLEBAR) ================= */}
          <g>
            {/* Far Arm reaching forward to far handlebar grip */}
            <path
              d="M 188 142 C 176 138, 162 134, 150 130"
              stroke="url(#pupVestGrad)"
              strokeWidth="13"
              strokeLinecap="round"
            />
            {/* Far White Sleeve Cuff */}
            <circle cx="150" cy="130" r="7.5" fill="#FFFFFF" />
            {/* Far Paw wrapping handlebar grip */}
            <circle cx="148" cy="129" r="6.5" fill="url(#pupFarFurGrad)" stroke="#94A3B8" strokeWidth="1.5" />
          </g>

          {/* ================= 8. RESQ: UPRIGHT, PLUMP & CUTE CHUBBY TORSO ================= */}
          {/* Upright posture: spine is naturally straight, cute plump belly curves outward */}
          <g filter="url(#softShadow)">
            {/* Main Chubby Vest / Torso */}
            <path
              d="M 180 136 C 188 132, 212 132, 220 136 C 226 152, 228 178, 228 210 C 228 216, 214 218, 196 218 C 178 218, 160 206, 156 184 C 152 164, 162 144, 180 136 Z"
              fill="url(#pupVestGrad)"
              stroke="#991B1B"
              strokeWidth="2"
            />

            {/* Soft Cream/White Center Belly Panel on the plump tummy */}
            <path
              d="M 182 142 C 190 138, 204 138, 208 144 C 206 166, 204 186, 202 208 C 188 210, 174 204, 170 190 C 166 174, 170 154, 182 142 Z"
              fill="url(#pupFurGrad)"
              opacity="0.9"
            />

            {/* High-Visibility Vest Safety Stripes curved gently over the rounded belly */}
            <path
              d="M 164 170 C 180 176, 206 178, 226 174"
              stroke="#FFFFFF"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M 162 184 C 180 190, 204 192, 227 186"
              stroke="#FDE047"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* Golden Shield Chest Badge on Vest */}
            <g>
              <path
                d="M 192 148 Q 202 148, 206 156 Q 206 170, 192 178 Q 178 170, 178 156 Q 182 148, 192 148 Z"
                fill="#FFFFFF"
                stroke="#F59E0B"
                strokeWidth="2"
              />
              {/* Golden Star of Life / Guardian Star on Shield */}
              <polygon
                points="192,154 194,159 199,159 195,162 197,167 192,164 187,167 189,162 185,159 190,159"
                fill="#F59E0B"
              />
            </g>
          </g>

          {/* ================= 9. NEAR LEG (LEFT LEG) IN RESCUE UNIFORM & BOOT ================= */}
          {/* Proportionate, clearly visible leg in matching rescue pants connected to lower torso */}
          <g filter="url(#softShadow)">
            {/* Near Thigh & Knee (Chubby, comfortable and anatomically connected) */}
            <path
              d="M 226 196 C 230 206, 222 220, 202 232 C 192 238, 184 246, 180 258 L 162 258 C 164 242, 172 232, 182 222 C 196 210, 214 200, 226 196 Z"
              fill="url(#rescuePantsGrad)"
              stroke="#0F172A"
              strokeWidth="2"
            />

            {/* Reflective Yellow Safety Stripe down the rescue trousers */}
            <path
              d="M 220 202 C 208 214, 194 228, 186 244 L 180 258"
              stroke="#FDE047"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {/* Trouser Cuff above boot */}
            <line x1="162" y1="258" x2="180" y2="258" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />

            {/* Near Rescue Boot firmly resting on the foot deck */}
            <path
              d="M 156 258 C 156 250, 168 248, 186 250 C 194 251, 198 255, 196 261 C 194 264, 180 265, 164 265 C 158 265, 156 262, 156 258 Z"
              fill="url(#rescueBootGrad)"
              stroke="#7F1D1D"
              strokeWidth="1.5"
            />
            {/* White Rubber Boot Sole */}
            <path
              d="M 154 264 L 196 264 C 196 267, 154 267, 154 264 Z"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="1"
            />
            {/* Boot Protective Toe Cap with Reflective Accent */}
            <path d="M 156 259 Q 162 257 166 263" stroke="#FDE047" strokeWidth="1.5" strokeLinecap="round" />
          </g>

          {/* ================= 10. VISIBLE NECK & RESCUE COLLAR ================= */}
          {/* Centrally aligned, visible neck solidly connecting upright torso to head */}
          <path
            d="M 178 114 C 178 124, 180 134, 184 140 L 204 140 C 202 132, 200 122, 196 114 Z"
            fill="url(#pupFurGrad)"
            stroke="#E2D9CC"
            strokeWidth="2"
          />
          {/* Rescue Collar */}
          <path
            d="M 178 130 C 186 135, 196 135, 204 130 L 205 136 C 197 141, 185 141, 177 136 Z"
            fill="#0284C7"
            stroke="#0369A1"
            strokeWidth="1.5"
          />
          {/* Golden Rescue ID Tag on Collar */}
          <circle cx="191" cy="142" r="3.5" fill="#F59E0B" stroke="#B45309" strokeWidth="1" />

          {/* ================= 11. RESQ: HEAD, FACE & EXPRESSION (CLEAN - NO BLACK STRING) ================= */}
          {/* Centrally aligned, expressive puppy head base */}
          <ellipse
            cx="188"
            cy="94"
            rx="35"
            ry="32"
            fill="url(#pupFurGrad)"
            stroke="#E2D9CC"
            strokeWidth="2"
          />

          {/* Cheerful Pink Cheek Blush */}
          <ellipse cx="162" cy="102" rx="6.5" ry="4.5" fill="#FDA4AF" opacity="0.8" />
          <ellipse cx="208" cy="102" rx="6.5" ry="4.5" fill="#FDA4AF" opacity="0.7" />

          {/* Big Expressive Puppy Eyes (Focused & Eager to Help) */}
          {/* Left Eye (Near / Direction of travel) */}
          <g>
            <ellipse cx="172" cy="88" rx="7.5" ry="9" fill="#0F172A" />
            {/* Eye Glints */}
            <circle cx="170" cy="85" r="3" fill="#FFFFFF" />
            <circle cx="174" cy="91" r="1.5" fill="#FFFFFF" />
            {/* Friendly Determined Eyebrow */}
            <path d="M 165 78 Q 173 74 180 78" stroke="#64748B" strokeWidth="2" strokeLinecap="round" />
          </g>

          {/* Right Eye (Far) */}
          <g>
            <ellipse cx="198" cy="88" rx="6.8" ry="8.2" fill="#0F172A" />
            <circle cx="196" cy="85" r="2.5" fill="#FFFFFF" />
            <circle cx="200" cy="91" r="1.2" fill="#FFFFFF" />
            <path d="M 192 78 Q 199 75 205 79" stroke="#64748B" strokeWidth="1.8" strokeLinecap="round" />
          </g>

          {/* Puppy Snout / Muzzle */}
          <ellipse cx="180" cy="104" rx="16" ry="10.5" fill="#FFFFFF" />

          {/* Dark Cute Puppy Nose */}
          <path
            d="M 174 99 C 174 96, 184 96, 184 99 C 184 104, 180 106, 179 106 C 178 106, 174 104, 174 99 Z"
            fill="#1E293B"
          />
          <ellipse cx="177" cy="98" rx="2" ry="1" fill="#FFFFFF" opacity="0.8" />

          {/* Happy Open Smile with Pink Tongue (Clean - NO CHIN STRAP / NO UNWANTED STRINGS) */}
          <path d="M 174 106 Q 178 109 182 106" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M 175 107 Q 178 116 181 107 Z" fill="#F43F5E" stroke="#1E293B" strokeWidth="1.2" />
          <ellipse cx="178" cy="111" rx="2" ry="1.5" fill="#FDA4AF" />

          {/* ================= 12. RESQ: NEAR FLOPPY EAR ================= */}
          {/* Floppy Left Ear flapping back dynamically in the wind */}
          <g>
            <path
              d="M 212 78 C 234 70, 264 76, 272 94 C 278 106, 266 116, 250 112 C 234 108, 220 92, 212 78 Z"
              fill="url(#pupFurGrad)"
              stroke="#E2D9CC"
              strokeWidth="2"
            />
            {/* Ear Inner Warm Accent */}
            <path
              d="M 228 82 C 244 78, 260 86, 264 98 C 259 104, 250 103, 240 97 Z"
              fill="#FDA4AF"
              opacity="0.8"
            />
          </g>

          {/* ================= 13. CERP EMERGENCY HELMET (CLEAN FIT - NO STRAP STRINGS) ================= */}
          <g filter="url(#softShadow)">
            {/* Helmet Dome naturally and centrally seated atop head */}
            <path
              d="M 154 76 C 154 40, 222 40, 222 76 C 222 78, 154 78, 154 76 Z"
              fill="url(#pupHelmetGrad)"
              stroke="#991B1B"
              strokeWidth="2"
            />
            {/* White Visor / Helmet Brim */}
            <path
              d="M 148 76 C 148 72, 228 72, 228 76 C 228 81, 148 81, 148 76 Z"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="1.5"
            />

            {/* Center Helmet Emblem: Emergency Medical Cross on White Crest */}
            <circle cx="188" cy="58" r="9" fill="#FFFFFF" stroke="#DC2626" strokeWidth="1.5" />
            <rect x="186" y="52" width="4" height="12" rx="1" fill="#DC2626" />
            <rect x="182" y="56" width="12" height="4" rx="1" fill="#DC2626" />

            {/* Helmet Beacon Light */}
            <g className="animate-cerp-beacon">
              <circle cx="188" cy="33" r="7" fill="url(#vehicleBeaconGlow)" />
            </g>
            <rect x="185" y="37" width="6" height="3" rx="1" fill="#334155" />
            <ellipse cx="188" cy="32" rx="3.5" ry="2.5" fill="#FDE047" stroke="#F59E0B" strokeWidth="1" />
          </g>

          {/* ================= 14. VEHICLE: FRONT WHEEL ================= */}
          <g filter="url(#softShadow)">
            {/* Front Tire */}
            <circle cx="102" cy="265" r="28" fill="url(#tireGrad)" stroke="#475569" strokeWidth="2" />
            {/* Inner Rim */}
            <circle cx="102" cy="265" r="18" fill="url(#rimGrad)" stroke="#334155" strokeWidth="1.5" />
            {/* Hub Cap with Medical Red Accent */}
            <circle cx="102" cy="265" r="7" fill="#DC2626" />
            <circle cx="102" cy="265" r="2.5" fill="#FFFFFF" />
            {/* Spokes */}
            <line x1="102" y1="247" x2="102" y2="283" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="84" y1="265" x2="120" y2="265" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
          </g>

          {/* Front Fork Suspension */}
          <line x1="102" y1="265" x2="132" y2="185" stroke="#94A3B8" strokeWidth="5" strokeLinecap="round" />
          <line x1="102" y1="265" x2="132" y2="185" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />

          {/* Front Curved Mudguard */}
          <path
            d="M 76 256 C 80 236, 114 234, 126 248"
            stroke="#DC2626"
            strokeWidth="6"
            strokeLinecap="round"
          />

          {/* ================= 15. VEHICLE: FRONT COWL & MEDICAL SHIELD ================= */}
          <g filter="url(#softShadow)">
            {/* Main Aerodynamic Front Cowl */}
            <path
              d="M 125 152 C 112 154, 92 170, 86 195 C 80 220, 94 252, 120 262 C 145 264, 155 240, 152 205 C 150 178, 142 152, 125 152 Z"
              fill="url(#scooterBodyGrad)"
              stroke="#991B1B"
              strokeWidth="2.5"
            />

            {/* Front Headlight (Illuminating the path forward) */}
            <path
              d="M 82 186 C 80 180, 82 172, 88 170 L 98 168 C 100 176, 98 188, 92 192 Z"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="2"
            />
            {/* Headlight Warm Glow beam */}
            <path
              d="M 82 172 L 50 162 L 48 202 L 82 186 Z"
              fill="#FDE047"
              fillOpacity="0.25"
            />

            {/* Prominent Emergency Medical Shield Crest on Front Cowl */}
            <circle cx="116" cy="204" r="17" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="2.5" />
            {/* Red First-Aid Medical Cross on Vehicle */}
            <rect x="113" y="193" width="6" height="22" rx="1.5" fill="#DC2626" />
            <rect x="105" y="201" width="22" height="6" rx="1.5" fill="#DC2626" />
          </g>

          {/* ================= 16. VEHICLE: STEERING STEM & HANDLEBARS ================= */}
          {/* Chrome Steering Stem */}
          <line x1="128" y1="154" x2="140" y2="128" stroke="#94A3B8" strokeWidth="6" strokeLinecap="round" />
          <line x1="128" y1="154" x2="140" y2="128" stroke="#E2E8F0" strokeWidth="3" strokeLinecap="round" />

          {/* Handlebar Crossbar */}
          <path d="M 120 130 L 160 128" stroke="#334155" strokeWidth="4.5" strokeLinecap="round" />
          {/* Left & Right Rubber Grip Handles */}
          <rect x="118" y="126" width="10" height="8" rx="2" fill="#0F172A" />
          <rect x="154" y="124" width="10" height="8" rx="2" fill="#0F172A" />

          {/* Digital Emergency Dashboard */}
          <rect x="134" y="124" width="12" height="7" rx="2" fill="#0284C7" stroke="#334155" strokeWidth="1" />
          <circle cx="140" cy="127" r="1" fill="#38BDF8" />

          {/* ================= 17. RESQ: NEAR ARM & PAW (ON LEFT HANDLEBAR) ================= */}
          {/* Near Arm reaching forward from shoulder naturally to left handlebar grip */}
          <g filter="url(#softShadow)">
            {/* Shoulder to Arm sleeve */}
            <path
              d="M 184 144 C 168 142, 144 136, 128 130 L 128 140 C 140 148, 164 156, 180 156 Z"
              fill="url(#pupVestGrad)"
              stroke="#991B1B"
              strokeWidth="1.5"
            />
            {/* Reflective White Cuff on sleeve */}
            <circle cx="128" cy="134" r="6" fill="#FFFFFF" />

            {/* Closed Puppy Paw wrapping naturally around the rubber grip */}
            <circle cx="124" cy="132" r="7.5" fill="url(#pupFurGrad)" stroke="#CBD5E1" strokeWidth="1.5" />
            {/* Curled digits on grip */}
            <path d="M 122 128 Q 126 130 124 135" stroke="#CBD5E1" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M 119 130 Q 123 132 121 137" stroke="#CBD5E1" strokeWidth="1.2" strokeLinecap="round" />
            {/* Pink thumb pad */}
            <ellipse cx="124" cy="129" rx="2" ry="1.5" fill="#FDA4AF" />
          </g>
        </svg>
      </div>
    </div>
  );
};
//anand