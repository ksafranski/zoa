export class Worm {
  private x: number;
  private y: number;
  private vx: number = 0;
  private vy: number = 0;
  private radius: number; // Base radius (width)
  private length: number; // Length of the worm (longer than width)
  private speed: number; // Constant speed, relative to size
  private maxWidth: number;
  private maxHeight: number;
  private morphTime: number = 0;
  private directionChangeTimer: number = 0;
  private directionChangeInterval: number = 2000 + Math.random() * 3000; // Change direction every 2-5 seconds
  private fadeOutTimer: number = 0; // Timer for fade-out animation
  private isFadingOut: boolean = false;
  private baseSpeed: number; // Store original speed
  public hasBeenScored: boolean = false; // Track if already scored to prevent multiple scoring
  private currentSpeed: number; // Current speed (can be boosted when avoiding)
  private pullForceX: number = 0; // External pull force X component
  private pullForceY: number = 0; // External pull force Y component
  private isBeingPulled: boolean = false; // Track if being pulled by blob hairs
  private fillR: number; // Fill color red component
  private fillG: number; // Fill color green component
  private fillB: number; // Fill color blue component
  private borderR: number; // Border color red component
  private borderG: number; // Border color green component
  private borderB: number; // Border color blue component
  private expansionPhase: number = 0; // 0 to 1, controls expansion/collapse cycle
  private expansionSpeed: number; // Speed of expansion/collapse animation
  private previousMovementAngle: number = 0; // Track previous movement angle for turn detection
  private smoothedMovementAngle: number = 0; // Smoothly interpolated angle for rendering
  private isTurning: boolean = false; // Track if currently turning
  private turnThreshold: number = Math.PI / 30; // ~6 degrees - threshold for detecting turns
  private wavePhase: number = 0; // Phase for S-curve wave animation
  private waveSpeed: number; // Speed of wave propagation along body
  private waveAmplitude: number; // How much the body curves (in radians)

  constructor(x: number, y: number, maxWidth: number, maxHeight: number, mainBlobRadius: number) {
    this.x = x;
    this.y = y;
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
    
    // Size: 15-35% of main blob (base radius), then 40% bigger for more ethereal presence
    const sizeRatio = (0.15 + Math.random() * 0.2) * 1.4; // 0.21 to 0.49 (40% bigger)
    this.radius = mainBlobRadius * sizeRatio;
    
    // Length is 3x the width (3:1 aspect ratio)
    this.length = this.radius * 3; // 3:1 ratio (length:width)
    
    // Whiteish green color
    this.fillR = parseInt('C0', 16);  // 192 (whiteish)
    this.fillG = parseInt('E0', 16);  // 224 (whiteish green)
    this.fillB = parseInt('C0', 16);  // 192 (whiteish)
    
    // Calculate border color (darker version)
    this.borderR = Math.max(0, this.fillR - 30);
    this.borderG = Math.max(0, this.fillG - 30);
    this.borderB = Math.max(0, this.fillB - 30);
    
    // Speed: base speed relative to size (larger = faster)
    // Same speed logic as Germ
    const baseSpeed = 0.01;
    const speedRange = 0.005;
    const sizeFactor = (this.radius - mainBlobRadius * 0.1) / (mainBlobRadius * 0.2); // 0 to 1
    this.baseSpeed = baseSpeed + speedRange * sizeFactor;
    this.currentSpeed = this.baseSpeed;
    this.speed = this.currentSpeed;
    
    // Expansion speed - faster expansion when moving faster
    this.expansionSpeed = 0.003 + Math.random() * 0.002; // Random speed variation
    
    // S-curve wave parameters
    this.waveSpeed = 0.002 + Math.random() * 0.001; // Wave propagation speed
    this.waveAmplitude = 0.15 + Math.random() * 0.1; // Wave amplitude (0.15 to 0.25 radians, ~8-14 degrees)
    
    // Initialize random direction
    const angle = Math.random() * Math.PI * 2;
    this.vx = Math.cos(angle) * this.speed;
    this.vy = Math.sin(angle) * this.speed;
    this.previousMovementAngle = angle;
    this.smoothedMovementAngle = angle;
  }

  public setBounds(maxWidth: number, maxHeight: number): void {
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  public getX(): number {
    return this.x;
  }

  public getY(): number {
    return this.y;
  }

  public getRadius(): number {
    // Return the larger dimension for collision detection
    return Math.max(this.radius, this.length);
  }

  public isUnderBlob(mainBlob: { getX: () => number; getY: () => number; getRadius: () => number }): boolean {
    const dx = mainBlob.getX() - this.x;
    const dy = mainBlob.getY() - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    // Consider creature "under" blob if it's within the blob's radius (not just touching edge)
    return distance < mainBlob.getRadius() * 0.8;
  }
  
  public isCollidingWith(mainBlob: { getX: () => number; getY: () => number; getRadius: () => number }): boolean {
    if (this.hasBeenScored) return false; // Already scored, don't detect collision again
    const dx = mainBlob.getX() - this.x;
    const dy = mainBlob.getY() - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const combinedRadius = this.getRadius() + mainBlob.getRadius();
    return distance < combinedRadius;
  }

  public startFadeOut(): void {
    this.hasBeenScored = true; // Mark as scored to prevent multiple scoring
    this.isFadingOut = true;
    this.fadeOutTimer = 0;
  }

  public getFadeOutProgress(): number {
    if (!this.isFadingOut) return 1.0;
    const fadeDuration = 1; // Instant disappear (1ms)
    return Math.max(0, 1.0 - (this.fadeOutTimer / fadeDuration));
  }

  public shouldRemove(): boolean {
    return this.isFadingOut && this.fadeOutTimer >= 1; // Remove instantly
  }

  public applyPullForce(pullX: number, pullY: number): void {
    this.pullForceX = pullX;
    this.pullForceY = pullY;
    this.isBeingPulled = true;
  }

  public clearPullForce(): void {
    this.pullForceX = 0;
    this.pullForceY = 0;
    this.isBeingPulled = false;
  }

  /**
   * Shrink the worm when being consumed by a stenta
   */
  public shrink(amount: number): void {
    const minRadius = 1.0; // Minimum radius before disappearing
    this.radius = Math.max(minRadius, this.radius - amount);
    // Also shrink length proportionally
    const originalLengthRatio = this.length / (this.radius + amount);
    this.length = this.radius * originalLengthRatio;
    
    // If very small, mark for removal
    if (this.radius <= minRadius) {
      this.startFadeOut();
    }
  }

  public update(deltaTime: number, otherCreatures: Array<{ getX: () => number; getY: () => number; getRadius: () => number; shouldRemove: () => boolean; isPointNearBody?: ((x: number, y: number, margin: number) => boolean) | null; getAvoidanceMarginForPoint?: (x: number, y: number) => number }>, mainBlob: { getX: () => number; getY: () => number; getRadius: () => number } | null): void {
    // Don't update if fading out
    if (this.isFadingOut) {
      this.fadeOutTimer += deltaTime;
      return;
    }

    // Update morphing animation time
    this.morphTime += deltaTime * 0.001;
    
    // Update wave phase for S-curve animation
    this.wavePhase += deltaTime * this.waveSpeed;
    
    // Calculate current movement angle
    const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    let currentMovementAngle: number;
    if (currentSpeed > 0.001) {
      currentMovementAngle = Math.atan2(this.vy, this.vx);
    } else {
      currentMovementAngle = this.previousMovementAngle;
    }
    
    // Detect if turning (angle change exceeds threshold)
    let angleDiff = currentMovementAngle - this.previousMovementAngle;
    // Normalize angle difference to -PI to PI
    while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
    
    this.isTurning = Math.abs(angleDiff) > this.turnThreshold;
    
    // Smoothly interpolate movement angle for rendering
    const angleSmoothingFactor = 0.15; // How quickly to rotate (lower = smoother but slower)
    let smoothedAngleDiff = currentMovementAngle - this.smoothedMovementAngle;
    // Normalize angle difference
    while (smoothedAngleDiff > Math.PI) smoothedAngleDiff -= 2 * Math.PI;
    while (smoothedAngleDiff < -Math.PI) smoothedAngleDiff += 2 * Math.PI;
    this.smoothedMovementAngle += smoothedAngleDiff * angleSmoothingFactor;
    // Normalize smoothed angle
    while (this.smoothedMovementAngle > Math.PI) this.smoothedMovementAngle -= 2 * Math.PI;
    while (this.smoothedMovementAngle < -Math.PI) this.smoothedMovementAngle += 2 * Math.PI;
    
    // Update expansion phase based on movement speed, but pause during turns
    if (currentSpeed > 0.001 && !this.isTurning) {
      // Expansion speed scales with movement speed
      const speedFactor = Math.min(currentSpeed / this.baseSpeed, 2.0); // Normalize to 0-2x
      this.expansionPhase += deltaTime * this.expansionSpeed * speedFactor;
      // Keep phase between 0 and 2*PI (full cycle: expand -> collapse -> expand)
      if (this.expansionPhase >= Math.PI * 2) {
        this.expansionPhase -= Math.PI * 2;
      }
    }
    // When turning, keep expansion phase constant (don't update it)
    
    // Update previous movement angle
    this.previousMovementAngle = currentMovementAngle;
    
    // Check for nearby entities to avoid (same logic as Germ)
    const avoidanceRadius = this.radius * 4; // Detection radius for other creatures
    const mainBlobAvoidanceRadius = 100; // 100px threshold for main blob
    const blobMaxSpeed = 0.06; // Blob's max speed
    const maxAvoidanceSpeed = blobMaxSpeed * 2; // 2x blob's max speed (0.12)
    let avoidanceX = 0;
    let avoidanceY = 0;
    let hasAvoidance = false;
    
    // Avoid other creatures
    for (const other of otherCreatures) {
      if (other.shouldRemove()) continue; // Skip fading out creatures
      
      const dx = other.getX() - this.x;
      const dy = other.getY() - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // Skip self by checking if distance is very small (same position)
      if (distance < 0.1) continue;
      
      // Check if this is a stenta (has isPointNearBody method) - check against entire body
      const otherAsAny = other as any;
      if (otherAsAny.isPointNearBody && typeof otherAsAny.isPointNearBody === 'function') {
        // For stentas, check if we're in their field of vision (being hunted)
        // If we're being hunted, DON'T evade - stentas are predators!
        const isBeingHunted = otherAsAny.isPointInFieldOfVision && 
                              typeof otherAsAny.isPointInFieldOfVision === 'function' &&
                              otherAsAny.isPointInFieldOfVision(this.x, this.y);
        
        if (!isBeingHunted) {
          // Only avoid stentas if NOT being hunted (outside field of vision)
          // Get position-specific avoidance margin (stronger near head)
          const stentaAvoidanceRadius = otherAsAny.getAvoidanceMarginForPoint 
            ? otherAsAny.getAvoidanceMarginForPoint(this.x, this.y)
            : 120; // Fallback to base margin
          
          // Check if within avoidance radius (similar to zoa avoidance)
          if (distance < stentaAvoidanceRadius && distance > 0) {
            // Calculate avoidance strength similar to zoa avoidance
            const avoidanceStrength = (stentaAvoidanceRadius - distance) / stentaAvoidanceRadius;
            
            // Stronger avoidance vector (similar to zoa)
            avoidanceX -= (dx / distance) * avoidanceStrength;
            avoidanceY -= (dy / distance) * avoidanceStrength;
            hasAvoidance = true;
          }
        }
        // If being hunted, don't add avoidance - let the stenta catch us!
      } else {
        // Standard circular avoidance for other creatures
        if (distance < avoidanceRadius && distance > 0) {
          // Normalize and invert (point away from other creature)
          const avoidanceStrength = (avoidanceRadius - distance) / avoidanceRadius; // Stronger when closer
          avoidanceX -= (dx / distance) * avoidanceStrength;
          avoidanceY -= (dy / distance) * avoidanceStrength;
          hasAvoidance = true;
        }
      }
    }
    
    // Avoid main blob with dynamic speed boost
    if (mainBlob) {
      const dx = mainBlob.getX() - this.x;
      const dy = mainBlob.getY() - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // If within 100px, activate avoidance and speed boost based on proximity
      if (distance < mainBlobAvoidanceRadius && distance > 0) {
        const avoidanceStrength = (mainBlobAvoidanceRadius - distance) / mainBlobAvoidanceRadius;
        avoidanceX -= (dx / distance) * avoidanceStrength;
        avoidanceY -= (dy / distance) * avoidanceStrength;
        hasAvoidance = true;
        
        // Speed scales with proximity: closer = faster, up to 2x blob max speed
        const proximityFactor = 1.0 - (distance / mainBlobAvoidanceRadius); // 0 at 100px, 1 at 0px
        this.currentSpeed = this.baseSpeed + (maxAvoidanceSpeed - this.baseSpeed) * proximityFactor;
        this.speed = this.currentSpeed;
      } else {
        // Not avoiding blob, return to base speed
        this.currentSpeed = this.baseSpeed;
        this.speed = this.currentSpeed;
      }
    } else {
      // No main blob, return to base speed
      this.currentSpeed = this.baseSpeed;
      this.speed = this.currentSpeed;
    }
    
    // Update direction change timer
    this.directionChangeTimer += deltaTime;
    
    // Check if we need to change direction (randomly, near edges, or for avoidance)
    const margin = this.getRadius() + 5; // Safety margin from edges
    const nearLeftEdge = this.x - margin < 0;
    const nearRightEdge = this.x + margin > this.maxWidth;
    const nearTopEdge = this.y - margin < 0;
    const nearBottomEdge = this.y + margin > this.maxHeight;
    
    const nearEdge = nearLeftEdge || nearRightEdge || nearTopEdge || nearBottomEdge;
    
    // Change direction if near edge, avoidance needed, or timer expired
    if (nearEdge || hasAvoidance || this.directionChangeTimer >= this.directionChangeInterval) {
      // Calculate current direction angle
      const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      let currentAngle: number;
      if (currentSpeed > 0.001) {
        currentAngle = Math.atan2(this.vy, this.vx);
      } else {
        // If not moving, use a random starting angle
        currentAngle = Math.random() * Math.PI * 2;
      }
      
      // Change direction (maximum 90 degrees from current)
      let newAngle: number;
      
      if (hasAvoidance) {
        // Prioritize avoidance - turn away from nearby entities
        const avoidanceAngle = Math.atan2(avoidanceY, avoidanceX);
        
        // Calculate angle difference (normalized to -PI to PI)
        let angleDiff = avoidanceAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        // Clamp to maximum 90 degrees (±π/2)
        const maxTurn = Math.PI / 2; // 90 degrees
        angleDiff = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        
        newAngle = currentAngle + angleDiff;
      } else if (nearEdge) {
        // When near edge, choose direction away from edges
        let awayX = 0;
        let awayY = 0;
        
        if (nearLeftEdge) awayX += 1;
        if (nearRightEdge) awayX -= 1;
        if (nearTopEdge) awayY += 1;
        if (nearBottomEdge) awayY -= 1;
        
        // Calculate desired angle away from edge
        const desiredAngle = Math.atan2(awayY, awayX);
        
        // Calculate angle difference (normalized to -PI to PI)
        let angleDiff = desiredAngle - currentAngle;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        // Clamp to maximum 90 degrees (±π/2)
        const maxTurn = Math.PI / 2; // 90 degrees
        angleDiff = Math.max(-maxTurn, Math.min(maxTurn, angleDiff));
        
        newAngle = currentAngle + angleDiff;
      } else {
        // Random direction change within ±90 degrees
        const maxTurn = Math.PI / 2; // 90 degrees
        const randomOffset = (Math.random() - 0.5) * 2 * maxTurn; // ±90 degrees
        newAngle = currentAngle + randomOffset;
      }
      
      this.vx = Math.cos(newAngle) * this.speed;
      this.vy = Math.sin(newAngle) * this.speed;
      
      // Reset timer and set new interval (only if timer expired, not for avoidance)
      if (this.directionChangeTimer >= this.directionChangeInterval) {
        this.directionChangeTimer = 0;
        this.directionChangeInterval = 2000 + Math.random() * 3000;
      }
    }
    
    // Apply pull force if being pulled by blob hairs
    if (this.isBeingPulled) {
      const pullSpeed = 0.08; // Speed at which creature is pulled (pixels per millisecond)
      this.x += this.pullForceX * pullSpeed * deltaTime;
      this.y += this.pullForceY * pullSpeed * deltaTime;
      // Clear pull force after applying (will be set again next frame if still grabbing)
      this.clearPullForce();
    } else {
      // Normal movement
      this.x += this.vx * deltaTime;
      this.y += this.vy * deltaTime;
    }
    
    // Ensure we never touch edges (bounce back if we do)
    if (this.x - this.getRadius() < 0) {
      this.x = this.getRadius();
      this.vx = Math.abs(this.vx); // Ensure moving right
    }
    if (this.x + this.getRadius() > this.maxWidth) {
      this.x = this.maxWidth - this.getRadius();
      this.vx = -Math.abs(this.vx); // Ensure moving left
    }
    if (this.y - this.getRadius() < 0) {
      this.y = this.getRadius();
      this.vy = Math.abs(this.vy); // Ensure moving down
    }
    if (this.y + this.getRadius() > this.maxHeight) {
      this.y = this.maxHeight - this.getRadius();
      this.vy = -Math.abs(this.vy); // Ensure moving up
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    // Set opacity based on fade-out state
    const savedAlpha = ctx.globalAlpha;
    const fadeProgress = this.getFadeOutProgress();
    ctx.globalAlpha = savedAlpha * 0.75 * fadeProgress; // 75% opacity for slight transparency, multiplied by any parent alpha
    
    // Use smoothed movement angle for rendering (prevents blinking)
    const movementAngle = this.smoothedMovementAngle;
    
    // Calculate expansion factor - more obvious variation (0.85 to 1.15)
    // More pronounced expansion/collapse animation
    // Use sine wave: sin(phase) goes from -1 to 1, so we map it to 0.85-1.15
    const expansionFactor = 0.85 + (Math.sin(this.expansionPhase) + 1) / 2 * 0.3; // 0.85 to 1.15
    
    // Current length varies with expansion (longer when expanded, shorter when collapsed)
    const currentLength = this.length * expansionFactor;
    // Current width varies inversely (narrower when expanded, thicker when collapsed)
    // When expansionFactor = 1.15 (expanded), width should be narrower
    // When expansionFactor = 0.85 (collapsed), width should be thicker
    // Map expansionFactor (0.85-1.15) to width factor (1.15-0.85) - inverse relationship
    const widthFactor = 2.0 - expansionFactor; // Maps 0.85->1.15, 1.0->1.0, 1.15->0.85
    const currentWidth = this.radius * widthFactor;
    
    // Draw rounded rectangle with 3:1 aspect ratio aligned with movement direction
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(movementAngle);
    
    // Calculate dimensions for rounded rectangle (3:1 ratio)
    const halfLength = currentLength / 2;
    const halfWidth = currentWidth / 2;
    const cornerRadius = halfWidth; // Radius equals half width for circular ends
    
    // Draw gradient layers for depth
    const gradientLayers = 5;
    const maxInset = Math.min(halfLength, halfWidth) * 0.25; // Maximum inset distance
    
    // Base color - much darker (innermost) for strong 3D effect
    const baseR = Math.max(0, this.fillR - 55);
    const baseG = Math.max(0, this.fillG - 55);
    const baseB = Math.max(0, this.fillB - 55);
    
    // Lightest color at edges - brighter for strong 3D effect
    const lightR = Math.min(255, this.fillR + 30);
    const lightG = Math.min(255, this.fillG + 30);
    const lightB = Math.min(255, this.fillB + 30);
    
    // Draw progressively inset darker layers (translucent)
    for (let layer = gradientLayers; layer >= 0; layer--) {
      const insetProgress = layer / gradientLayers; // 0 = fully inset (base color), 1 = outer (light color)
      
      // Calculate inset amount for this layer
      const layerInset = maxInset * (1 - insetProgress);
      
      // Calculate dimensions for this layer
      const layerHalfLength = halfLength - layerInset;
      const layerHalfWidth = halfWidth - layerInset;
      const layerCornerRadius = Math.max(0, cornerRadius - layerInset);
      
      // Calculate color: darker as we go inward
      const lightness = insetProgress;
      const r = baseR + Math.floor((lightR - baseR) * lightness);
      const g = baseG + Math.floor((lightG - baseG) * lightness);
      const b = baseB + Math.floor((lightB - baseB) * lightness);
      // Very transparent background for ethereal feel
      const color = `rgba(${r}, ${g}, ${b}, 0.05)`;
      
      // Draw rounded rectangle for this layer
      ctx.beginPath();
      
      if (layerHalfLength > 0 && layerHalfWidth > 0) {
        if (ctx.roundRect) {
          ctx.roundRect(-layerHalfLength, -layerHalfWidth, layerHalfLength * 2, layerHalfWidth * 2, layerCornerRadius);
        } else {
          // Manually draw rounded rectangle with circular ends
          ctx.moveTo(-layerHalfLength + layerCornerRadius, -layerHalfWidth);
          ctx.lineTo(layerHalfLength - layerCornerRadius, -layerHalfWidth);
          ctx.arc(layerHalfLength - layerCornerRadius, 0, layerCornerRadius, -Math.PI / 2, Math.PI / 2, false);
          ctx.lineTo(-layerHalfLength + layerCornerRadius, layerHalfWidth);
          ctx.arc(-layerHalfLength + layerCornerRadius, 0, layerCornerRadius, Math.PI / 2, -Math.PI / 2, false);
          ctx.closePath();
        }
        
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
    
    // Draw border with lighter, more opaque version of fill color
    ctx.beginPath();
    
    if (ctx.roundRect) {
      ctx.roundRect(-halfLength, -halfWidth, currentLength, currentWidth, cornerRadius);
    } else {
      ctx.moveTo(-halfLength + cornerRadius, -halfWidth);
      ctx.lineTo(halfLength - cornerRadius, -halfWidth);
      ctx.arc(halfLength - cornerRadius, 0, cornerRadius, -Math.PI / 2, Math.PI / 2, false);
      ctx.lineTo(-halfLength + cornerRadius, halfWidth);
      ctx.arc(-halfLength + cornerRadius, 0, cornerRadius, Math.PI / 2, -Math.PI / 2, false);
      ctx.closePath();
    }
    
    // Lighter, more opaque border - lighten the fill color by adding 40
    const borderR = Math.min(255, this.fillR + 40);
    const borderG = Math.min(255, this.fillG + 40);
    const borderB = Math.min(255, this.fillB + 40);
    const borderColor = `rgba(${borderR}, ${borderG}, ${borderB}, 0.7)`;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.stroke();
    
    ctx.restore();
    
    // Restore alpha
    ctx.globalAlpha = savedAlpha;
  }
}

