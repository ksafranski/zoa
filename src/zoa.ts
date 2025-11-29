export class Zoa {
  private x: number;
  private y: number;
  private vx: number = 0;
  private vy: number = 0;
  private radius: number = 25; // Start slightly smaller
  private targetRadius: number = 25; // Target radius for smooth growth animation
  private baseMaxSpeed: number = 0.06; // Base max speed (pixels per millisecond) - slower movement
  private maxSpeed: number = 0.06; // Current max speed (scaled by distance)
  private minSpeed: number = 0.008; // Minimum drift speed - gentle drift
  private accelerationTime: number = 500; // Acceleration phase (ms) - elongated for smoother acceleration
  private baseDecelerationTime: number = 3500; // Base deceleration time (ms) - scales with distance
  private decelerationTime: number = 3500; // Current deceleration time (scaled by distance)
  private movePhase: 'turning' | 'accelerating' | 'maintaining' | 'decelerating' | 'drifting' = 'drifting';
  private phaseTimer: number = 0;
  private targetVx: number = 0;
  private targetVy: number = 0;
  private targetX: number | null = null;
  private targetY: number | null = null;
  private maintainingTime: number = 0;
  private initialAccelSpeed: number = 0; // Speed when acceleration phase starts
  private targetDirection: number | null = null; // Target direction angle in radians
  private initialTurnAngle: number = 0; // Initial angle difference when target is set (for turn completion tracking)
  private baseTurnRate: number = 0.0015; // Base turn rate (radians per millisecond) - higher = sharper turns (halved for wider/smoother turns)
  private smoothedSpeed: number = 0; // Smoothed speed for turn rate calculation to prevent jumps
  private smoothedTurnRate: number = 0; // Smoothed turn rate to prevent jumps
  private maxWidth: number;
  private maxHeight: number;
  private morphTime: number = 0; // Time for morphing animation
  private numPoints: number = 16; // Number of points for amoeba shape
  private morphAmplitude: number = 8; // How much the shape can morph (subtle)
  private dots: Array<{ relX: number; relY: number; radius: number; baseAngle: number; baseDistance: number }> = []; // Dots inside zoa with random movement
  private hairGrabStates: Map<any, Array<{ hairIndex: number; baseX: number; baseY: number; targetX: number; targetY: number; currentX: number; currentY: number }>> = new Map(); // Track which hairs are grabbing which bacteria
  private hairPositions: Map<number, { currentX: number; currentY: number }> = new Map(); // Track smooth positions for each hair
  private static readonly BASE_HAIR_LENGTH: number = 13; // Starting hair length
  private static readonly MAX_HAIR_LENGTH: number = Zoa.BASE_HAIR_LENGTH * 4; // Maximum hair length (4x starting length)

  constructor(x: number, y: number, maxWidth: number, maxHeight: number) {
    this.x = x;
    this.y = y;
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
    
    // Initialize dots inside zoa (evenly distributed, avoiding gradient edge area)
    const numDots = 15;
    const maxAttempts = 200;
    let attempts = 0;
    
    // Keep dots within inner area (avoiding the outer gradient area)
    // Gradient covers outer 25% (maxInset), so keep dots well within inner area
    const maxDotDistance = 0.55; // Stay within 55% of radius to add more padding from gradient
    
    // Use a grid-based approach with random jitter for uniform distribution
    const gridSize = Math.ceil(Math.sqrt(numDots));
    const cellSize = (this.radius * maxDotDistance * 2) / gridSize;
    
    for (let i = 0; i < numDots && attempts < maxAttempts; attempts++) {
      let relX: number, relY: number;
      
      if (i < gridSize * gridSize) {
        // Use grid positions with jitter
        const gridX = (i % gridSize);
        const gridY = Math.floor(i / gridSize);
        const centerX = (gridX + 0.5) * cellSize - this.radius * maxDotDistance;
        const centerY = (gridY + 0.5) * cellSize - this.radius * maxDotDistance;
        
        // Add random jitter within cell
        relX = centerX + (Math.random() - 0.5) * cellSize * 0.6;
        relY = centerY + (Math.random() - 0.5) * cellSize * 0.6;
      } else {
        // Fill remaining with random positions
        const angle = Math.random() * Math.PI * 2;
        const distance = Math.random() * this.radius * maxDotDistance;
        relX = Math.cos(angle) * distance;
        relY = Math.sin(angle) * distance;
      }
      
      // Normalize coordinates (store as fraction of radius)
      const normalizedX = relX / this.radius;
      const normalizedY = relY / this.radius;
      
      // Check if within inner area bounds (avoiding gradient)
      const distance = Math.sqrt(normalizedX * normalizedX + normalizedY * normalizedY);
      if (distance <= maxDotDistance) {
        const angle = Math.atan2(normalizedY, normalizedX);
        this.dots.push({
          relX: normalizedX,
          relY: normalizedY,
          radius: 1.0 + Math.random() * 0.8, // Smaller size between 1.0 and 1.8
          baseAngle: angle,
          baseDistance: distance
        });
        i++;
      }
    }
  }

  public setBounds(maxWidth: number, maxHeight: number): void {
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  public getRadius(): number {
    return this.radius;
  }

  /**
   * Grow the zoa slightly when consuming a bacterium
   * Uses smooth animation by updating target radius
   */
  public grow(amount: number = 1.2): void {
    this.targetRadius += amount;
    // Ensure zoa doesn't grow too large (optional cap)
    // this.targetRadius = Math.min(this.targetRadius, 50);
  }

  public getX(): number {
    return this.x;
  }

  public getY(): number {
    return this.y;
  }

  /**
   * Calculate speed multiplier based on distance in zoa widths
   * 1 zoa width = slower (0.5x), 5+ zoa widths = faster (1.5x)
   */
  private calculateSpeedMultiplier(distance: number): number {
    const zoaWidth = this.radius * 2;
    const distanceInWidths = distance / zoaWidth;
    
    // Scale from 0.5x at 1 width to 1.5x at 5+ widths
    // Use smooth curve: 0.5 + (distanceInWidths - 1) / 4 * 1.0
    // Clamp between 0.5 and 1.5
    const multiplier = Math.max(0.5, Math.min(1.5, 0.5 + (distanceInWidths - 1) / 4 * 1.0));
    return multiplier;
  }

  /**
   * Calculate deceleration time based on distance
   * Shorter distances = faster deceleration (shorter time)
   * Longer distances = slower deceleration (longer time)
   */
  private calculateDecelerationTime(distance: number): number {
    const zoaWidth = this.radius * 2;
    const distanceInWidths = distance / zoaWidth;
    
    // Scale deceleration time: shorter for short distances, longer for long distances
    // At 1 zoa width: 0.3x deceleration time (faster deceleration)
    // At 5+ zoa widths: 1.0x deceleration time (normal deceleration)
    // Use smooth curve: 0.3 + (distanceInWidths - 1) / 4 * 0.7
    // Clamp between 0.3 and 1.0
    const timeMultiplier = Math.max(0.3, Math.min(1.0, 0.3 + (distanceInWidths - 1) / 4 * 0.7));
    return this.baseDecelerationTime * timeMultiplier;
  }

  /**
   * Calculate turn rate based on current speed
   * Higher speed = slower turn rate (wider turn radius)
   * Lower speed = faster turn rate (tighter turn radius)
   * Uses current maxSpeed for normalization to account for distance-based speed scaling
   */
  private calculateTurnRate(currentSpeed: number): number {
    // Normalize speed relative to current maxSpeed (not baseMaxSpeed)
    // This accounts for distance-based speed scaling
    const normalizedSpeed = Math.min(currentSpeed / this.maxSpeed, 2.0);
    
    // Turn rate decreases as speed increases, but less aggressively
    // At speed 0: turn rate = baseTurnRate * 1.3 (can turn quickly when slow)
    // At speed = maxSpeed: turn rate = baseTurnRate (normal turn rate)
    // At speed = 2*maxSpeed: turn rate = baseTurnRate * 0.7 (slightly wider turn when fast)
    // Use smoother curve that's less aggressive about reducing turn rate
    // This allows better turning at higher speeds while still having wider radius
    const speedFactor = 1.3 - (normalizedSpeed * 0.3);
    return this.baseTurnRate * Math.max(0.7, speedFactor);
  }

  /**
   * Plan movement phases based on current distance to target
   * Called after turn is mostly complete to plan acceleration/maintaining/deceleration
   */
  private planMovementPhases(distance: number): void {
    // Calculate average speed during acceleration
    const avgAccelSpeed = this.maxSpeed * 0.75;
    
    // Calculate distance needed for acceleration
    const accelDistance = avgAccelSpeed * this.accelerationTime;
    
    // Calculate distance needed for deceleration
    const avgDecelSpeed = (this.maxSpeed + this.minSpeed) / 2;
    const decelDistance = avgDecelSpeed * this.decelerationTime;
    
    // Calculate maintained speed phase duration
    const totalPhaseDistance = accelDistance + decelDistance;
    if (distance > totalPhaseDistance) {
      // We have room for a maintained speed phase
      const maintainingDistance = distance - totalPhaseDistance;
      this.maintainingTime = maintainingDistance / this.maxSpeed;
    } else {
      // Distance is too short for full accel/decel phases
      // No maintained speed phase - will transition directly from accel to decel
      this.maintainingTime = 0;
    }
  }

  public setTarget(x: number, y: number): void {
    // Calculate direction from zoa to click point
    const dx = x - this.x;
    const dy = y - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    if (distance > 0) {
      // Store target position
      this.targetX = x;
      this.targetY = y;
      
      // Calculate speed multiplier based on distance in zoa widths
      const speedMultiplier = this.calculateSpeedMultiplier(distance);
      this.maxSpeed = this.baseMaxSpeed * speedMultiplier;
      // Scale minSpeed proportionally
      this.minSpeed = 0.01 * speedMultiplier;
      
      // Calculate deceleration time based on distance (shorter distances = faster deceleration)
      this.decelerationTime = this.calculateDecelerationTime(distance);
      
      // Store target direction angle (will gradually turn toward this)
      const targetDirection = Math.atan2(dy, dx);
      this.targetDirection = targetDirection;
      
      // Calculate initial turn angle for tracking turn completion
      const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      let currentDirection: number;
      if (currentSpeed > 0.001) {
        currentDirection = Math.atan2(this.vy, this.vx);
      } else {
        currentDirection = targetDirection; // No turn needed if not moving
      }
      
      // Calculate initial angle difference
      let angleDiff = targetDirection - currentDirection;
      while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
      while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
      this.initialTurnAngle = Math.abs(angleDiff);
      
      // Calculate target velocity direction (will be gradually approached)
      this.targetVx = (dx / distance) * this.maxSpeed;
      this.targetVy = (dy / distance) * this.maxSpeed;
      
      // If we need a significant turn (> 15 degrees), start with a turning phase
      // This ensures we're properly aligned before planning movement phases
      if (this.initialTurnAngle > Math.PI / 12) { // ~15 degrees
        // Start in turning phase - will transition to movement phases once aligned
        this.movePhase = 'turning';
        this.phaseTimer = 0;
        // Initialize smoothed speed and turn rate with current values for smooth transitions
        const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        this.smoothedSpeed = Math.max(this.minSpeed, currentSpeed);
        this.smoothedTurnRate = this.calculateTurnRate(this.smoothedSpeed);
        // Movement phases will be calculated once turn is mostly complete
        this.maintainingTime = 0;
      } else {
        // Small or no turn needed - go straight to movement planning
        this.planMovementPhases(distance);
        // Store current speed as initial acceleration speed
        const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        this.initialAccelSpeed = Math.max(this.minSpeed, currentSpeed);
        this.movePhase = 'accelerating';
        this.phaseTimer = 0;
      }
    }
  }

  public update(deltaTime: number): void {
    // Update morphing animation time
    this.morphTime += deltaTime * 0.001;
    
    // Smoothly animate radius growth towards target radius
    const radiusSmoothingFactor = 0.015; // Smooth growth animation
    if (Math.abs(this.targetRadius - this.radius) > 0.01) {
      this.radius += (this.targetRadius - this.radius) * radiusSmoothingFactor;
    } else {
      this.radius = this.targetRadius; // Snap to target when very close
    }
    
    // Smooth hair grab states (update even when not rendering)
    // This ensures smooth movement between frames
    for (const grabStates of this.hairGrabStates.values()) {
      for (const grabState of grabStates) {
        const smoothingFactor = 0.08; // Reduced from 0.15 for slower, smoother movement
        grabState.currentX += (grabState.targetX - grabState.currentX) * smoothingFactor;
        grabState.currentY += (grabState.targetY - grabState.currentY) * smoothingFactor;
        
        // Clamp grab state position to maximum hair length
        const hairDx = grabState.currentX - grabState.baseX;
        const hairDy = grabState.currentY - grabState.baseY;
        const hairDistance = Math.sqrt(hairDx * hairDx + hairDy * hairDy);
        if (hairDistance > Zoa.MAX_HAIR_LENGTH) {
          const normalizedDx = hairDx / hairDistance;
          const normalizedDy = hairDy / hairDistance;
          grabState.currentX = grabState.baseX + normalizedDx * Zoa.MAX_HAIR_LENGTH;
          grabState.currentY = grabState.baseY + normalizedDy * Zoa.MAX_HAIR_LENGTH;
        }
      }
    }
    
    // Update phase timer
    this.phaseTimer += deltaTime;
    
    // Gradually turn toward target direction if we have one
    if (this.targetDirection !== null) {
      const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      
      // Only apply turning if we have meaningful velocity
      if (currentSpeed > 0.001) {
        // Smooth speed changes to prevent turn rate jumps
        const speedSmoothingFactor = 0.2;
        if (this.smoothedSpeed === 0) {
          this.smoothedSpeed = currentSpeed;
        } else {
          this.smoothedSpeed = this.smoothedSpeed + (currentSpeed - this.smoothedSpeed) * speedSmoothingFactor;
        }
        
        // Also smooth turn rate
        const desiredTurnRate = this.calculateTurnRate(this.smoothedSpeed);
        const turnRateSmoothingFactor = 0.15;
        if (this.smoothedTurnRate === 0) {
          this.smoothedTurnRate = desiredTurnRate;
        } else {
          this.smoothedTurnRate = this.smoothedTurnRate + (desiredTurnRate - this.smoothedTurnRate) * turnRateSmoothingFactor;
        }
        
        // Calculate current direction angle
        const currentDirection = Math.atan2(this.vy, this.vx);
        
        // Calculate angle difference (normalized to -PI to PI)
        let angleDiff = this.targetDirection - currentDirection;
        
        // Normalize angle difference to shortest path (-PI to PI)
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        // Use smoothed turn rate for consistent, smooth turning
        const turnRate = this.smoothedTurnRate;
        
        // Calculate maximum angle we can turn this frame
        const maxTurnAngle = turnRate * deltaTime;
        
        // Turn toward target direction smoothly (but not more than maxTurnAngle)
        let turnAngle = Math.max(-maxTurnAngle, Math.min(maxTurnAngle, angleDiff));
        
        // Apply rotation to velocity vector
        const cos = Math.cos(turnAngle);
        const sin = Math.sin(turnAngle);
        const newVx = this.vx * cos - this.vy * sin;
        const newVy = this.vx * sin + this.vy * cos;
        
        this.vx = newVx;
        this.vy = newVy;
        
        // Only clear target direction if we're in a movement phase (not turning phase)
        // The turning phase handles its own transition logic
        if (this.movePhase !== 'turning' && Math.abs(angleDiff) < 0.05) {
          this.targetDirection = null;
          this.initialTurnAngle = 0;
          this.smoothedTurnRate = 0; // Reset smoothed turn rate
        }
      } else {
        // If we're not moving, immediately align with target direction
        this.vx = Math.cos(this.targetDirection) * 0.001;
        this.vy = Math.sin(this.targetDirection) * 0.001;
        this.targetDirection = null;
        this.initialTurnAngle = 0;
        this.smoothedTurnRate = 0; // Reset smoothed turn rate
      }
    }
    
    // Handle movement phases
    if (this.movePhase === 'turning') {
      // Turning phase - complete the turn before planning movement
      const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      
      if (this.targetDirection !== null && currentSpeed > 0.001) {
        // Smooth speed changes to prevent turn rate jumps
        const speedSmoothingFactor = 0.2;
        if (this.smoothedSpeed === 0) {
          this.smoothedSpeed = currentSpeed;
        } else {
          this.smoothedSpeed = this.smoothedSpeed + (currentSpeed - this.smoothedSpeed) * speedSmoothingFactor;
        }
        
        // Calculate current direction
        const currentDirection = Math.atan2(this.vy, this.vx);
        
        // Calculate angle difference (normalized to -PI to PI)
        let angleDiff = this.targetDirection - currentDirection;
        while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
        while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
        
        const remainingTurn = Math.abs(angleDiff);
        
        // Calculate desired turn rate based on smoothed speed
        const desiredTurnRate = this.calculateTurnRate(this.smoothedSpeed);
        
        // Smooth the turn rate itself to prevent jumps
        const turnRateSmoothingFactor = 0.1;
        if (this.smoothedTurnRate === 0) {
          this.smoothedTurnRate = desiredTurnRate;
        } else {
          this.smoothedTurnRate = this.smoothedTurnRate + (desiredTurnRate - this.smoothedTurnRate) * turnRateSmoothingFactor;
        }
        
        // For wider turns, reduce turn rate slightly for smoother turns
        let finalTurnRate = this.smoothedTurnRate;
        if (this.initialTurnAngle > Math.PI / 2) {
          const reductionFactor = Math.min(0.3, (this.initialTurnAngle - Math.PI / 2) / (Math.PI / 2) * 0.3);
          finalTurnRate = this.smoothedTurnRate * (1 - reductionFactor);
        }
        
        // Calculate turn radius: radius = speed / angular_velocity
        const turnRadius = this.smoothedSpeed / finalTurnRate;
        
        // Calculate maximum angle we can turn this frame
        const maxTurnAngle = finalTurnRate * deltaTime;
        
        // Turn toward target direction smoothly
        const turnRatio = Math.min(1, remainingTurn / (maxTurnAngle + 0.001));
        const smoothFactor = turnRatio * turnRatio * (3 - 2 * turnRatio); // Smoothstep
        let turnAngle = Math.sign(angleDiff) * Math.min(remainingTurn, maxTurnAngle * smoothFactor);
        
        // Apply rotation to velocity vector
        const cos = Math.cos(turnAngle);
        const sin = Math.sin(turnAngle);
        const newVx = this.vx * cos - this.vy * sin;
        const newVy = this.vx * sin + this.vy * cos;
        
        this.vx = newVx;
        this.vy = newVy;
        
        // Maintain current speed during turn (don't accelerate or decelerate)
        const currentSpeedAfterTurn = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (currentSpeedAfterTurn > 0.001) {
          const maintainSpeed = Math.max(this.minSpeed, currentSpeed);
          const dirX = this.vx / currentSpeedAfterTurn;
          const dirY = this.vy / currentSpeedAfterTurn;
          this.vx = dirX * maintainSpeed;
          this.vy = dirY * maintainSpeed;
        }
        
        // Calculate alignment threshold based on turn radius, distance to target, and speed
        // Higher speed and longer distance require more precise alignment
        let alignmentThreshold: number;
        if (this.targetX !== null && this.targetY !== null) {
          const dx = this.targetX - this.x;
          const dy = this.targetY - this.y;
          const distanceToTarget = Math.sqrt(dx * dx + dy * dy);
          
          // Factor in speed: at higher speeds, we need tighter alignment
          // Normalize speed relative to maxSpeed to get a speed factor (0 to 1+)
          const speedFactor = Math.min(this.smoothedSpeed / this.maxSpeed, 2.0);
          
          // Factor in distance: longer distances need tighter alignment
          // Small angle errors compound over distance
          const zoaWidth = this.radius * 2;
          const distanceInWidths = distanceToTarget / zoaWidth;
          // For longer distances, we need proportionally tighter alignment
          const distanceFactor = Math.min(1.0, distanceInWidths / 10); // Scale up to 10 zoa widths
          
          // For wider turns, use turn radius, speed, AND distance to determine required precision
          if (this.initialTurnAngle > Math.PI / 2 && distanceToTarget > 0) {
            // Wide turn: ensure angle error accounts for turn radius, distance, AND speed
            // Calculate maximum acceptable angle error based on geometry
            // At distance D with angle error θ, miss distance ≈ D * sin(θ) ≈ D * θ (for small θ)
            // We want miss distance < turnRadius * someFactor
            // So: D * θ < turnRadius * factor
            // Therefore: θ < (turnRadius * factor) / D
            
            // Base angle error calculation
            const maxMissDistance = turnRadius * 0.3; // Allow miss up to 30% of turn radius
            let baseAngleError = Math.atan(maxMissDistance / distanceToTarget);
            
            // Apply speed factor: higher speed requires tighter alignment
            // At maxSpeed, reduce threshold by 60%; at 2x maxSpeed, reduce by 80%
            const speedMultiplier = 1.0 - (speedFactor * 0.4); // 1.0 at speed 0, 0.6 at maxSpeed, 0.2 at 2x maxSpeed
            
            // Apply distance factor: longer distances need tighter alignment
            // At 10+ zoa widths, reduce threshold by additional 40%
            const distanceMultiplier = 1.0 - (distanceFactor * 0.4);
            
            const maxAngleError = baseAngleError * speedMultiplier * distanceMultiplier;
            
            // Clamp between very tight (0.3°) at high speed/long distance and moderate (3°) at low speed/short distance
            const minThreshold = Math.PI / 600; // ~0.3 degrees (very tight)
            const maxThreshold = Math.PI / 60; // ~3 degrees
            alignmentThreshold = Math.max(minThreshold, Math.min(maxAngleError, maxThreshold));
          } else if (this.initialTurnAngle > Math.PI / 4) {
            // Medium turn: factor in speed and distance for precision
            const baseThreshold = Math.PI / 36; // ~5 degrees base
            const speedMultiplier = 1.0 - (speedFactor * 0.4); // Reduce by up to 40% at high speed
            const distanceMultiplier = 1.0 - (distanceFactor * 0.3); // Reduce by up to 30% at long distance
            alignmentThreshold = baseThreshold * speedMultiplier * distanceMultiplier;
          } else {
            // Small turn: still factor in speed and distance but less critical
            const baseThreshold = Math.PI / 18; // ~10 degrees base
            const speedMultiplier = 1.0 - (speedFactor * 0.3); // Reduce by up to 30% at high speed
            const distanceMultiplier = 1.0 - (distanceFactor * 0.2); // Reduce by up to 20% at long distance
            alignmentThreshold = baseThreshold * speedMultiplier * distanceMultiplier;
          }
        } else {
          // Fallback if no target position - still factor in speed
          const baseThreshold = Math.PI / 18; // ~10 degrees
          const speedFactor = Math.min(this.smoothedSpeed / this.maxSpeed, 2.0);
          const speedMultiplier = 1.0 - (speedFactor * 0.3);
          alignmentThreshold = baseThreshold * speedMultiplier;
        }
        
        // Once aligned according to threshold, transition to movement phases
        if (remainingTurn < alignmentThreshold) {
          // Recalculate distance to target
          if (this.targetX !== null && this.targetY !== null) {
            const dx = this.targetX - this.x;
            const dy = this.targetY - this.y;
            const remainingDistance = Math.sqrt(dx * dx + dy * dy);
            
            // Plan movement phases based on remaining distance and current speed
            this.planMovementPhases(remainingDistance);
            
            // Store current speed as initial acceleration speed
            const currentSpeedAtTransition = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
            this.initialAccelSpeed = Math.max(this.minSpeed, currentSpeedAtTransition);
            
            // Transition to accelerating phase
            this.movePhase = 'accelerating';
            this.phaseTimer = 0;
            
            // Keep target direction for continued alignment during movement phases
            // Don't clear it - we'll use it during deceleration for arc correction
            // Only clear initialTurnAngle since we've completed the initial turn
            this.initialTurnAngle = 0;
          }
        }
      } else if (this.targetDirection !== null) {
        // If not moving, start moving slowly in target direction
        this.vx = Math.cos(this.targetDirection) * this.minSpeed;
        this.vy = Math.sin(this.targetDirection) * this.minSpeed;
        this.smoothedSpeed = this.minSpeed;
      }
    } else if (this.movePhase === 'accelerating') {
      // Quick acceleration phase
      const progress = Math.min(1, this.phaseTimer / this.accelerationTime);
      // Ease out curve for smooth acceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      
      // Calculate target speed based on eased progress
      // Accelerate from initial speed to max speed
      const speedRange = this.maxSpeed - this.initialAccelSpeed;
      const targetSpeed = this.initialAccelSpeed + (speedRange * eased);
      
      // Preserve current direction and apply target speed
      const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      if (currentSpeed > 0.001) {
        const dirX = this.vx / currentSpeed;
        const dirY = this.vy / currentSpeed;
        this.vx = dirX * targetSpeed;
        this.vy = dirY * targetSpeed;
      } else {
        // If no current direction, use target direction or stored target velocity
        if (this.targetDirection !== null) {
          this.vx = Math.cos(this.targetDirection) * targetSpeed;
          this.vy = Math.sin(this.targetDirection) * targetSpeed;
        } else {
          // Use initial speed for directionless case
          const initialEased = this.initialAccelSpeed + (speedRange * eased);
          this.vx = this.targetVx * (initialEased / this.maxSpeed);
          this.vy = this.targetVy * (initialEased / this.maxSpeed);
        }
      }
      
      // Check if we need to start decelerating early based on distance
      let shouldTransition = false;
      if (this.targetX !== null && this.targetY !== null && this.maintainingTime === 0) {
        const dx = this.targetX - this.x;
        const dy = this.targetY - this.y;
        const distanceToTarget = Math.sqrt(dx * dx + dy * dy);
        
        // Calculate distance needed for deceleration
        const avgDecelSpeed = (this.maxSpeed + this.minSpeed) / 2;
        const decelDistance = avgDecelSpeed * this.decelerationTime;
        
        // Start decelerating early if we're close enough
        if (distanceToTarget <= decelDistance) {
          shouldTransition = true;
        }
      }
      
      // Transition to maintaining or decelerating when acceleration completes or early if needed
      if (progress >= 1 || shouldTransition) {
        // Ensure we're at max speed (or current speed if transitioning early)
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > 0.001) {
          const dirX = this.vx / speed;
          const dirY = this.vy / speed;
          // If transitioning early, use current speed; otherwise use max speed
          const targetSpeed = shouldTransition ? speed : this.maxSpeed;
          this.vx = dirX * targetSpeed;
          this.vy = dirY * targetSpeed;
        }
        
        // Transition to maintaining phase if we have one, otherwise go straight to decelerating
        if (this.maintainingTime > 0 && !shouldTransition) {
          this.movePhase = 'maintaining';
          this.phaseTimer = 0;
        } else {
          // Ensure target direction is set for deceleration arc correction
          if (this.targetDirection === null && this.targetX !== null && this.targetY !== null) {
            const dx = this.targetX - this.x;
            const dy = this.targetY - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance > 0) {
              this.targetDirection = Math.atan2(dy, dx);
            }
          }
          this.movePhase = 'decelerating';
          this.phaseTimer = 0;
        }
      }
    } else if (this.movePhase === 'maintaining') {
      // Maintain max speed phase with slow turning toward target
      const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      
      // Continue aligning with target during travel phase (slow turn at speed)
      if (this.targetX !== null && this.targetY !== null && speed > 0.001) {
        // Calculate target direction from current position
        const dx = this.targetX - this.x;
        const dy = this.targetY - this.y;
        const distanceToTarget = Math.sqrt(dx * dx + dy * dy);
        
        if (distanceToTarget > 0.1) {
          // Calculate desired direction toward target
          const desiredDirection = Math.atan2(dy, dx);
          
          // Update target direction for turning logic
          if (this.targetDirection === null) {
            this.targetDirection = desiredDirection;
          } else {
            // Smoothly update target direction (it may change slightly as we approach)
            const angleDiff = desiredDirection - this.targetDirection;
            // Normalize angle difference
            let normalizedDiff = angleDiff;
            while (normalizedDiff > Math.PI) normalizedDiff -= 2 * Math.PI;
            while (normalizedDiff < -Math.PI) normalizedDiff += 2 * Math.PI;
            
            // Gradually update target direction (smooth transition)
            const directionUpdateRate = 0.1;
            this.targetDirection += normalizedDiff * directionUpdateRate;
          }
          
          // Smooth speed for turn rate calculation
          if (this.smoothedSpeed === 0) {
            this.smoothedSpeed = speed;
          } else {
            this.smoothedSpeed = this.smoothedSpeed + (speed - this.smoothedSpeed) * 0.2;
          }
          
          // Calculate current direction
          const currentDirection = Math.atan2(this.vy, this.vx);
          
          // Calculate angle difference
          let angleDiff = this.targetDirection - currentDirection;
          while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
          while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
          
          // Calculate turn rate - at max speed, turn rate is slower (wider radius)
          // But we still want some turning capability
          const turnRate = this.calculateTurnRate(this.smoothedSpeed);
          
          // Smooth turn rate
          const desiredTurnRate = turnRate;
          if (this.smoothedTurnRate === 0) {
            this.smoothedTurnRate = desiredTurnRate;
          } else {
            this.smoothedTurnRate = this.smoothedTurnRate + (desiredTurnRate - this.smoothedTurnRate) * 0.15;
          }
          
          // Calculate maximum angle we can turn this frame
          const maxTurnAngle = this.smoothedTurnRate * deltaTime;
          
          // Turn toward target direction smoothly (slow turn during travel)
          const remainingTurn = Math.abs(angleDiff);
          const turnRatio = Math.min(1, remainingTurn / (maxTurnAngle + 0.001));
          const smoothFactor = turnRatio * turnRatio * (3 - 2 * turnRatio); // Smoothstep
          let turnAngle = Math.sign(angleDiff) * Math.min(remainingTurn, maxTurnAngle * smoothFactor);
          
          // Apply rotation to velocity vector
          const cos = Math.cos(turnAngle);
          const sin = Math.sin(turnAngle);
          const newVx = this.vx * cos - this.vy * sin;
          const newVy = this.vx * sin + this.vy * cos;
          
          // Apply max speed to the turned direction
          const turnedSpeed = Math.sqrt(newVx * newVx + newVy * newVy);
          if (turnedSpeed > 0.001) {
            const dirX = newVx / turnedSpeed;
            const dirY = newVy / turnedSpeed;
            this.vx = dirX * this.maxSpeed;
            this.vy = dirY * this.maxSpeed;
          }
        } else {
          // Very close to target - just maintain max speed in current direction
          if (speed > 0.001) {
            const dirX = this.vx / speed;
            const dirY = this.vy / speed;
            this.vx = dirX * this.maxSpeed;
            this.vy = dirY * this.maxSpeed;
          }
        }
      } else {
        // No target or no speed - maintain max speed in current direction
        if (speed > 0.001) {
          const dirX = this.vx / speed;
          const dirY = this.vy / speed;
          this.vx = dirX * this.maxSpeed;
          this.vy = dirY * this.maxSpeed;
        }
      }
      
      // Check distance to target and transition early if needed
      if (this.targetX !== null && this.targetY !== null) {
        const dx = this.targetX - this.x;
        const dy = this.targetY - this.y;
        const distanceToTarget = Math.sqrt(dx * dx + dy * dy);
        
        // Calculate distance needed for deceleration
        const avgDecelSpeed = (this.maxSpeed + this.minSpeed) / 2;
        const decelDistance = avgDecelSpeed * this.decelerationTime;
        
        // Ensure target direction is set for deceleration arc correction
        if (this.targetDirection === null) {
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance > 0) {
            this.targetDirection = Math.atan2(dy, dx);
          }
        }
        
        // Start decelerating when we're close enough OR when maintaining phase completes
        if (distanceToTarget <= decelDistance || this.phaseTimer >= this.maintainingTime) {
          this.movePhase = 'decelerating';
          this.phaseTimer = 0;
        }
      } else if (this.phaseTimer >= this.maintainingTime) {
        // Fallback: transition when maintaining phase completes
        this.movePhase = 'decelerating';
        this.phaseTimer = 0;
      }
    } else if (this.movePhase === 'decelerating') {
      // Deceleration phase - time scales with distance
      const progress = Math.min(1, this.phaseTimer / this.decelerationTime);
      // Ease in curve for smooth deceleration
      const eased = 1 - progress;
      
      // Calculate current speed (from maxSpeed down to minSpeed)
      const currentSpeed = this.minSpeed + (this.maxSpeed - this.minSpeed) * eased;
      
      // Continue aligning with target during deceleration to create an arc path
      if (this.targetX !== null && this.targetY !== null) {
        // Calculate target direction from current position
        const dx = this.targetX - this.x;
        const dy = this.targetY - this.y;
        const distanceToTarget = Math.sqrt(dx * dx + dy * dy);
        
        if (distanceToTarget > 0.1) {
          // Calculate desired direction toward target
          const desiredDirection = Math.atan2(dy, dx);
          
          // Update target direction for turning logic
          if (this.targetDirection === null) {
            this.targetDirection = desiredDirection;
          } else {
            // Smoothly update target direction (it may change slightly as we approach)
            const angleDiff = desiredDirection - this.targetDirection;
            // Normalize angle difference
            let normalizedDiff = angleDiff;
            while (normalizedDiff > Math.PI) normalizedDiff -= 2 * Math.PI;
            while (normalizedDiff < -Math.PI) normalizedDiff += 2 * Math.PI;
            
            // Gradually update target direction (smooth transition)
            const directionUpdateRate = 0.1; // How quickly to update direction
            this.targetDirection += normalizedDiff * directionUpdateRate;
          }
          
          // Apply turning during deceleration
          const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
          if (speed > 0.001) {
            // Smooth speed for turn rate calculation
            if (this.smoothedSpeed === 0) {
              this.smoothedSpeed = speed;
            } else {
              this.smoothedSpeed = this.smoothedSpeed + (speed - this.smoothedSpeed) * 0.2;
            }
            
            // Calculate current direction
            const currentDirection = Math.atan2(this.vy, this.vx);
            
            // Calculate angle difference
            let angleDiff = this.targetDirection - currentDirection;
            while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
            while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
            
            // Calculate turn rate based on current speed (slower speed = faster turn rate)
            const turnRate = this.calculateTurnRate(this.smoothedSpeed);
            
            // Smooth turn rate
            const desiredTurnRate = turnRate;
            if (this.smoothedTurnRate === 0) {
              this.smoothedTurnRate = desiredTurnRate;
            } else {
              this.smoothedTurnRate = this.smoothedTurnRate + (desiredTurnRate - this.smoothedTurnRate) * 0.15;
            }
            
            // Calculate maximum angle we can turn this frame
            const maxTurnAngle = this.smoothedTurnRate * deltaTime;
            
            // Turn toward target direction smoothly
            const remainingTurn = Math.abs(angleDiff);
            const turnRatio = Math.min(1, remainingTurn / (maxTurnAngle + 0.001));
            const smoothFactor = turnRatio * turnRatio * (3 - 2 * turnRatio); // Smoothstep
            let turnAngle = Math.sign(angleDiff) * Math.min(remainingTurn, maxTurnAngle * smoothFactor);
            
            // Apply rotation to velocity vector
            const cos = Math.cos(turnAngle);
            const sin = Math.sin(turnAngle);
            const newVx = this.vx * cos - this.vy * sin;
            const newVy = this.vx * sin + this.vy * cos;
            
            // Apply deceleration speed to the turned direction
            const turnedSpeed = Math.sqrt(newVx * newVx + newVy * newVy);
            if (turnedSpeed > 0.001) {
              const dirX = newVx / turnedSpeed;
              const dirY = newVy / turnedSpeed;
              this.vx = dirX * currentSpeed;
              this.vy = dirY * currentSpeed;
            }
          } else {
            // If speed is too low, align directly with target
            this.vx = Math.cos(this.targetDirection) * currentSpeed;
            this.vy = Math.sin(this.targetDirection) * currentSpeed;
          }
        } else {
          // Very close to target - just apply speed to current direction
          const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
          if (speed > 0.001) {
            const dirX = this.vx / speed;
            const dirY = this.vy / speed;
            this.vx = dirX * currentSpeed;
            this.vy = dirY * currentSpeed;
          }
        }
      } else {
        // No target - apply speed to velocity direction
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speed > 0.001) {
          const dirX = this.vx / speed;
          const dirY = this.vy / speed;
          this.vx = dirX * currentSpeed;
          this.vy = dirY * currentSpeed;
        }
      }
      
      // Check if we've reached the target
      if (this.targetX !== null && this.targetY !== null) {
        const dx = this.targetX - this.x;
        const dy = this.targetY - this.y;
        const distanceToTarget = Math.sqrt(dx * dx + dy * dy);
        
        // If we're very close to target, smoothly transition to drifting
        // Ensure we've slowed down enough before switching
        if (distanceToTarget < 5 && currentSpeed <= this.minSpeed * 1.5) {
          this.movePhase = 'drifting';
          this.targetX = null;
          this.targetY = null;
          this.targetDirection = null;
          this.initialTurnAngle = 0;
        }
      }
      
      // Switch to drifting phase when deceleration is complete
      if (progress >= 1) {
        this.movePhase = 'drifting';
        this.targetX = null;
        this.targetY = null;
        this.targetDirection = null;
        this.initialTurnAngle = 0;
      }
    } else {
      // Drifting phase - maintain minimum speed
      const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      if (speed > 0.001) {
        const dirX = this.vx / speed;
        const dirY = this.vy / speed;
        this.vx = dirX * this.minSpeed;
        this.vy = dirY * this.minSpeed;
      }
    }

    // Update position
    this.x += this.vx * deltaTime;
    this.y += this.vy * deltaTime;

    // Handle wall collisions with proper angle reflection
    this.handleWallCollisions();
  }

  private handleWallCollisions(): void {
    let hitWall = false;
    
    // Left wall collision
    if (this.x - this.radius < 0) {
      this.x = this.radius;
      this.vx = -this.vx;
      hitWall = true;
    }
    
    // Right wall collision
    if (this.x + this.radius > this.maxWidth) {
      this.x = this.maxWidth - this.radius;
      this.vx = -this.vx;
      hitWall = true;
    }
    
    // Top wall collision
    if (this.y - this.radius < 0) {
      this.y = this.radius;
      this.vy = -this.vy;
      hitWall = true;
    }
    
    // Bottom wall collision
    if (this.y + this.radius > this.maxHeight) {
      this.y = this.maxHeight - this.radius;
      this.vy = -this.vy;
      hitWall = true;
    }
    
    // Switch to drifting phase when hitting a wall
    if (hitWall) {
      this.movePhase = 'drifting';
      this.targetX = null;
      this.targetY = null;
      this.targetDirection = null;
      this.initialTurnAngle = 0;
    }
  }


  /**
   * Generate inset points by moving each point inward along its normal vector
   */
  private generateInsetPoints(points: { x: number; y: number }[], insetAmount: number): { x: number; y: number }[] {
    const insetPoints: { x: number; y: number }[] = [];
    
    for (let i = 0; i < points.length; i++) {
      const prev = points[(i - 1 + points.length) % points.length];
      const curr = points[i];
      const next = points[(i + 1) % points.length];
      
      // Calculate edge vectors
      const edge1X = curr.x - prev.x;
      const edge1Y = curr.y - prev.y;
      const edge2X = next.x - curr.x;
      const edge2Y = next.y - curr.y;
      
      // Normalize edge vectors
      const len1 = Math.sqrt(edge1X * edge1X + edge1Y * edge1Y);
      const len2 = Math.sqrt(edge2X * edge2X + edge2Y * edge2Y);
      
      if (len1 > 0 && len2 > 0) {
        const norm1X = -edge1Y / len1; // Perpendicular to edge1 (pointing inward)
        const norm1Y = edge1X / len1;
        const norm2X = -edge2Y / len2; // Perpendicular to edge2 (pointing inward)
        const norm2Y = edge2X / len2;
        
        // Average the two normals for smooth inset
        const avgNormX = (norm1X + norm2X) / 2;
        const avgNormY = (norm1Y + norm2Y) / 2;
        const avgNormLen = Math.sqrt(avgNormX * avgNormX + avgNormY * avgNormY);
        
        if (avgNormLen > 0) {
          // Normalize and apply inset
          const insetX = curr.x + (avgNormX / avgNormLen) * insetAmount;
          const insetY = curr.y + (avgNormY / avgNormLen) * insetAmount;
          insetPoints.push({ x: insetX, y: insetY });
        } else {
          insetPoints.push({ x: curr.x, y: curr.y });
        }
      } else {
        insetPoints.push({ x: curr.x, y: curr.y });
      }
    }
    
    return insetPoints;
  }

  /**
   * Check if a point is inside the zoa shape using ray casting algorithm
   */
  private isPointInsideZoa(x: number, y: number, points: { x: number; y: number }[]): boolean {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const xi = points[i].x;
      const yi = points[i].y;
      const xj = points[j].x;
      const yj = points[j].y;
      
      const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  /**
   * Draw zoa shape from points
   */
  private drawZoaShape(ctx: CanvasRenderingContext2D, points: { x: number; y: number }[]): void {
    ctx.beginPath();
    
    // Use quadratic curves for smooth organic shape
    for (let i = 0; i < points.length; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % points.length];
      const p3 = points[(i + 2) % points.length];
      
      if (i === 0) {
        ctx.moveTo(p1.x, p1.y);
      }
      
      // Calculate control point for smooth curve
      const cpX = p2.x;
      const cpY = p2.y;
      
      ctx.quadraticCurveTo(cpX, cpY, (p2.x + p3.x) / 2, (p2.y + p3.y) / 2);
    }
    
    ctx.closePath();
  }


  public render(ctx: CanvasRenderingContext2D): void {
    // Generate amoeba shape points
    const points: { x: number; y: number }[] = [];
    
    for (let i = 0; i < this.numPoints; i++) {
      const angle = (i / this.numPoints) * Math.PI * 2;
      
      // Use multiple sine waves with different frequencies and phases for organic morphing
      const wave1 = Math.sin(this.morphTime * 0.8 + angle * 2) * 0.5;
      const wave2 = Math.sin(this.morphTime * 1.2 + angle * 3) * 0.3;
      const wave3 = Math.sin(this.morphTime * 0.6 + angle * 5) * 0.2;
      
      // Combine waves for organic variation
      const morphOffset = (wave1 + wave2 + wave3) * this.morphAmplitude;
      const currentRadius = this.radius + morphOffset;
      
      const x = this.x + Math.cos(angle) * currentRadius;
      const y = this.y + Math.sin(angle) * currentRadius;
      
      points.push({ x, y });
    }

    // Draw inset layers for edge-following gradient effect
    // INVERTED: darker at edges, lighter in center
    const gradientLayers = 10;
    const maxInset = this.radius * 0.4; // Maximum inset distance
    
    // Light color - lighter blue (innermost/center) for inverted effect
    const centerR = parseInt('A0', 16);  // 160 - lighter center
    const centerG = parseInt('C0', 16);  // 192 - lighter center
    const centerB = parseInt('E0', 16);  // 224 - lighter center
    
    // Dark color at edges - darker blue
    const edgeR = parseInt('50', 16);   // 80 - darker edges
    const edgeG = parseInt('70', 16);   // 112 - darker edges
    const edgeB = parseInt('90', 16);   // 144 - darker edges
    
    // Draw outer shape with darkest color first (translucent ghost effect)
    const outerColor = `rgba(${edgeR}, ${edgeG}, ${edgeB}, 0.2)`;
    
    this.drawZoaShape(ctx, points);
    ctx.fillStyle = outerColor;
    ctx.fill();
    
    // Draw progressively inset lighter layers (translucent, lighter toward center)
    let currentPoints = points;
    for (let layer = 1; layer <= gradientLayers; layer++) {
      const insetProgress = layer / gradientLayers; // 1 = fully inset (center/light color)
      
      // Calculate color: lighter as we go inward, interpolating from edge to center color
      const r = edgeR + Math.floor((centerR - edgeR) * insetProgress);
      const g = edgeG + Math.floor((centerG - edgeG) * insetProgress);
      const b = edgeB + Math.floor((centerB - edgeB) * insetProgress);
      // Translucent ghost effect - lighter in center with opacity variation
      const alpha = 0.15 + (insetProgress * 0.2); // 0.15 to 0.35
      const color = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      
      // Generate inset points for this layer
      const layerInset = maxInset / gradientLayers;
      currentPoints = this.generateInsetPoints(currentPoints, layerInset);
      
      // Draw inset layer
      this.drawZoaShape(ctx, currentPoints);
      ctx.fillStyle = color;
      ctx.fill();
    }
    
    // Draw static dots inside blob (positioned relative to blob center)
    // Use clipping to keep dots within blob shape
    ctx.save();
    this.drawZoaShape(ctx, points);
    ctx.clip();
    
    // Dot color: whiteish blue (translucent for ghost effect)
    const dotR = parseInt('B0', 16);  // 176
    const dotG = parseInt('D0', 16);  // 208
    const dotB = parseInt('E8', 16);  // 232
    const dotColor = `rgba(${dotR}, ${dotG}, ${dotB}, 0.3)`;
    
    ctx.fillStyle = dotColor;
    // Maximum distance from center to avoid gradient area (with extra padding)
    const maxDotDistance = this.radius * 0.55;
    
    for (const dot of this.dots) {
      // Add random movement synchronized with blob morphing
      // Use morphTime to create smooth, organic movement
      const movementSpeed = 0.15; // Movement amplitude relative to morph speed
      const angleOffset = Math.sin(this.morphTime * 0.5 + dot.baseAngle * 3) * movementSpeed;
      const distanceOffset = Math.cos(this.morphTime * 0.7 + dot.baseDistance * 5) * movementSpeed * 0.3;
      
      // Calculate new position with movement
      const currentAngle = dot.baseAngle + angleOffset;
      const currentDistance = Math.max(0, Math.min(maxDotDistance / this.radius, dot.baseDistance + distanceOffset));
      
      let dotX = this.x + Math.cos(currentAngle) * currentDistance * this.radius;
      let dotY = this.y + Math.sin(currentAngle) * currentDistance * this.radius;
      
      // Check distance from center to ensure dot stays in inner area (avoiding gradient)
      const dx = dotX - this.x;
      const dy = dotY - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // If dot is too far from center (in gradient area), move it inward
      if (distance > maxDotDistance) {
        const normalizedDx = dx / distance;
        const normalizedDy = dy / distance;
        dotX = this.x + normalizedDx * maxDotDistance;
        dotY = this.y + normalizedDy * maxDotDistance;
        // Update normalized coordinates
        dot.relX = (dotX - this.x) / this.radius;
        dot.relY = (dotY - this.y) / this.radius;
      }
      
      // Also ensure dot stays inside blob shape
      if (!this.isPointInsideZoa(dotX, dotY, points)) {
        // Move dot towards blob center until it's inside
        const dotDx = dotX - this.x;
        const dotDy = dotY - this.y;
        const dotDistance = Math.sqrt(dotDx * dotDx + dotDy * dotDy);
        if (dotDistance > 0) {
          // Try moving inward in steps, but don't exceed maxDotDistance
          for (let step = 0.1; step <= 1.0; step += 0.1) {
            const testX = this.x + dotDx * (1 - step);
            const testY = this.y + dotDy * (1 - step);
            const testDistance = Math.sqrt((testX - this.x) ** 2 + (testY - this.y) ** 2);
            if (this.isPointInsideZoa(testX, testY, points) && testDistance <= maxDotDistance) {
              dotX = testX;
              dotY = testY;
              // Update normalized coordinates
              dot.relX = (dotX - this.x) / this.radius;
              dot.relY = (dotY - this.y) / this.radius;
              break;
            }
          }
        }
      }
      
      ctx.beginPath();
      ctx.arc(dotX, dotY, dot.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    
    ctx.restore();
    
    // Draw border with darker blue tone (ghost border)
    this.drawZoaShape(ctx, points);
    ctx.strokeStyle = '#A0C0E0'; // Darker blue border for ghost effect
    ctx.lineWidth = 1;
    ctx.stroke();

    // Draw hairs around the zoa perimeter
    this.drawHairs(ctx, points, []);
  }

  /**
   * Check if a bacterium is being grabbed by at least 2 hairs
   */
  public isBacteriumGrabbed(bacterium: any): boolean {
    const grabStates = this.hairGrabStates.get(bacterium);
    return grabStates !== undefined && grabStates.length >= 2;
  }

  /**
   * Check if at least one hair is touching the nucleus of a stenta
   * Made more forgiving - if hairs are close enough to the nucleus, consider it connected
   */
  public isStentaNucleusTouched(stenta: any): boolean {
    const grabStates = this.hairGrabStates.get(stenta);
    if (!grabStates || grabStates.length === 0) {
      return false;
    }

    // Get nucleus position and radius
    const nucleusPos = stenta.getNucleusPosition();
    const nucleusLongRadius = stenta.getNucleusRadius(); // This returns long radius (2x short)
    
    // Make detection much more forgiving - use a larger touch radius
    // This allows connection even if hairs aren't perfectly on the nucleus
    const touchRadius = nucleusLongRadius * 2.5; // Much larger margin for easier detection (was 1.3)
    
    // Check if any hair can reach the nucleus
    for (const grabState of grabStates) {
      // Check multiple positions: base, current (smoothed), and target
      const positionsToCheck = [
        { x: grabState.baseX, y: grabState.baseY }, // Hair base position
        { x: grabState.currentX, y: grabState.currentY }, // Current smoothed position
        { x: grabState.targetX, y: grabState.targetY } // Target position (nucleus)
      ];
      
      for (const pos of positionsToCheck) {
        const dx = pos.x - nucleusPos.x;
        const dy = pos.y - nucleusPos.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Hair is touching if it's within the touch radius
        if (distance <= touchRadius) {
          return true;
        }
      }
      
      // Also check if the hair segment (from base to current/target) intersects the nucleus
      // Check if nucleus is within MAX_HAIR_LENGTH of the hair base
      const dxFromBase = nucleusPos.x - grabState.baseX;
      const dyFromBase = nucleusPos.y - grabState.baseY;
      const distFromBase = Math.sqrt(dxFromBase * dxFromBase + dyFromBase * dyFromBase);
      
      // If nucleus is within reachable distance from hair base, consider it touching
      // Make this check more forgiving too
      if (distFromBase <= Zoa.MAX_HAIR_LENGTH + touchRadius) {
        return true;
      }
    }
    
    return false;
  }

  /**
   * Update grab states for bacteria near hairs
   */
  private updateGrabStates(zoaPoints: { x: number; y: number }[], bacteria: Array<any>, hairLength: number, hairSpacing: number, grabRadius: number): void {
    // Calculate total perimeter length
    let totalPerimeter = 0;
    for (let i = 0; i < zoaPoints.length; i++) {
      const p1 = zoaPoints[i];
      const p2 = zoaPoints[(i + 1) % zoaPoints.length];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      totalPerimeter += Math.sqrt(dx * dx + dy * dy);
    }
    
    // Calculate number of hairs based on spacing
    const numHairs = Math.floor(totalPerimeter / hairSpacing);
    const maxHairsPerBacterium = 2;
    
    // Clear old grab states for bacteria that are gone
    const activeBacteria = new Set(bacteria.filter(c => !c.shouldRemove()));
    for (const [bacterium] of this.hairGrabStates.entries()) {
      if (!activeBacteria.has(bacterium)) {
        this.hairGrabStates.delete(bacterium);
      }
    }
    
    // Collect all hair positions
    const hairPositions: Array<{ index: number; baseX: number; baseY: number; outwardX: number; outwardY: number }> = [];
    let currentDistance = 0;
    let hairIndex = 0;
    
    for (let i = 0; i < zoaPoints.length && hairIndex < numHairs; i++) {
      const p1 = zoaPoints[i];
      const p2 = zoaPoints[(i + 1) % zoaPoints.length];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const segmentLength = Math.sqrt(dx * dx + dy * dy);
      
      while (currentDistance < segmentLength && hairIndex < numHairs) {
        const t = currentDistance / segmentLength;
        const baseX = p1.x + dx * t;
        const baseY = p1.y + dy * t;
        
        const centerDx = baseX - this.x;
        const centerDy = baseY - this.y;
        const centerDist = Math.sqrt(centerDx * centerDx + centerDy * centerDy);
        const outwardX = centerDx / centerDist;
        const outwardY = centerDy / centerDist;
        
        hairPositions.push({ index: hairIndex, baseX, baseY, outwardX, outwardY });
        
        currentDistance += hairSpacing;
        hairIndex++;
      }
      
      currentDistance -= segmentLength;
    }
    
    // Assign hairs to bacteria
    for (const bacterium of bacteria) {
      if (bacterium.shouldRemove()) continue;
      
      // Check if this is a stenta (has getNucleusPosition method)
      const isStenta = typeof (bacterium as any).getNucleusPosition === 'function';
      
      let targetX: number;
      let targetY: number;
      let targetRadius: number;
      
      if (isStenta) {
        // For stentas, target the nucleus instead of body center
        const nucleusPos = (bacterium as any).getNucleusPosition();
        targetX = nucleusPos.x;
        targetY = nucleusPos.y;
        targetRadius = (bacterium as any).getNucleusRadius();
      } else {
        // For regular bacteria, use body center
        targetX = bacterium.getX();
        targetY = bacterium.getY();
        targetRadius = bacterium.getRadius();
      }
      
      // Find distances from all hairs to this target (nucleus for stentas, center for others)
      const hairDistances: Array<{ hair: typeof hairPositions[0]; distance: number }> = [];
      
      for (const hair of hairPositions) {
        const dxToTarget = targetX - hair.baseX;
        const dyToTarget = targetY - hair.baseY;
        const distToTarget = Math.sqrt(dxToTarget * dxToTarget + dyToTarget * dyToTarget);
        
        if (distToTarget < grabRadius + targetRadius) {
          hairDistances.push({ hair, distance: distToTarget });
        }
      }
      
      // Sort by distance and take closest 2
      hairDistances.sort((a, b) => a.distance - b.distance);
      const assignedHairs = hairDistances.slice(0, maxHairsPerBacterium);
      
      // Update grab states for assigned hairs
      if (assignedHairs.length > 0) {
        if (!this.hairGrabStates.has(bacterium)) {
          this.hairGrabStates.set(bacterium, []);
        }
        
        const grabStates = this.hairGrabStates.get(bacterium)!;
        const assignedIndices = new Set(assignedHairs.map(ah => ah.hair.index));
        
        // Remove hairs no longer assigned
        for (let i = grabStates.length - 1; i >= 0; i--) {
          if (!assignedIndices.has(grabStates[i].hairIndex)) {
            grabStates.splice(i, 1);
          }
        }
        
        // Add or update assigned hairs
        for (const assigned of assignedHairs) {
          const existingState = grabStates.find(s => s.hairIndex === assigned.hair.index);
          
          if (existingState) {
            // Update target smoothly
            existingState.targetX = targetX;
            existingState.targetY = targetY;
            existingState.baseX = assigned.hair.baseX;
            existingState.baseY = assigned.hair.baseY;
          } else {
            // Initialize new grab state with current position
            const defaultEndX = assigned.hair.baseX + assigned.hair.outwardX * hairLength;
            const defaultEndY = assigned.hair.baseY + assigned.hair.outwardY * hairLength;
            grabStates.push({
              hairIndex: assigned.hair.index,
              baseX: assigned.hair.baseX,
              baseY: assigned.hair.baseY,
              targetX: targetX,
              targetY: targetY,
              currentX: defaultEndX,
              currentY: defaultEndY
            });
          }
        }
      } else {
        // No hairs assigned, remove grab state
        this.hairGrabStates.delete(bacterium);
      }
    }
  }

  public applyHairPullForces(bacteria: Array<any>): void {
    // Generate zoa shape points to check hair positions
    const points: { x: number; y: number }[] = [];
    
    for (let i = 0; i < this.numPoints; i++) {
      const angle = (i / this.numPoints) * Math.PI * 2;
      const wave1 = Math.sin(this.morphTime * 0.8 + angle * 2) * 0.5;
      const wave2 = Math.sin(this.morphTime * 1.2 + angle * 3) * 0.3;
      const wave3 = Math.sin(this.morphTime * 0.6 + angle * 5) * 0.2;
      const morphOffset = (wave1 + wave2 + wave3) * this.morphAmplitude;
      const currentRadius = this.radius + morphOffset;
      const x = this.x + Math.cos(angle) * currentRadius;
      const y = this.y + Math.sin(angle) * currentRadius;
      points.push({ x, y });
    }
    
    const hairLength = Zoa.BASE_HAIR_LENGTH;
    const hairSpacing = 10;
    const grabRadius = Zoa.MAX_HAIR_LENGTH; // Detection radius based on maximum hair reach
    
    // Update grab states here so they're available before rendering
    this.updateGrabStates(points, bacteria, hairLength, hairSpacing, grabRadius);
    
    // Apply pull forces only to bacteria that are actually being grabbed by hairs
    // Only pull when at least 2 hairs are grabbing (same condition as isBacteriumGrabbed)
    // Stentas are handled differently - they shrink instead of being pulled
    for (const [bacterium, grabStates] of this.hairGrabStates.entries()) {
      if (bacterium.shouldRemove()) continue;
      
      // Check if this is a stenta (has setBeingAttacked method)
      const isStenta = typeof (bacterium as any).setBeingAttacked === 'function';
      
      if (isStenta) {
        // Check if stenta is small enough to be pulled in (30% of original size)
        const isSmallEnough = (bacterium as any).isSmallEnoughToPull ? (bacterium as any).isSmallEnoughToPull() : false;
        
        if (isSmallEnough) {
          // When stenta is small enough, treat it like a regular bacterium
          // Apply pull force when at least 2 hairs are grabbing (same as worms/germs)
          if (grabStates.length >= 2) {
            const bacteriumX = bacterium.getX();
            const bacteriumY = bacterium.getY();
            
            // Calculate pull direction (toward zoa center)
            const pullDirX = (this.x - bacteriumX);
            const pullDirY = (this.y - bacteriumY);
            const pullDist = Math.sqrt(pullDirX * pullDirX + pullDirY * pullDirY);
            
            if (pullDist > 0) {
              const normalizedPullX = pullDirX / pullDist;
              const normalizedPullY = pullDirY / pullDist;
              
              // Pull strength based on number of hairs grabbing (more hairs = stronger pull)
              // Normalize to 0-1 range, with 2 hairs = 0.5 strength, more hairs = stronger
              const pullStrength = Math.min(1.0, 0.5 + (grabStates.length - 2) * 0.25);
              
              bacterium.applyPullForce(normalizedPullX, normalizedPullY);
            }
          }
          // Stop attacking when small enough - switch to pull mode
          (bacterium as any).setBeingAttacked(false);
        } else {
          // For large stentas, make detection very forgiving
          // If hairs are assigned to the stenta, consider it connected
          // This makes it easier to establish and maintain connection
          if (grabStates.length >= 1) {
            // At least one hair is assigned to the stenta - establish connection
            // The connection will persist for a short time even if hairs move slightly
            (bacterium as any).setBeingAttacked(true);
          } else {
            // No hairs assigned - let connection timer handle disconnection
            // (don't immediately stop, let the timer in stenta handle it)
          }
        }
      } else {
        // For regular bacteria, apply pull force when at least 2 hairs are grabbing
        if (grabStates.length >= 2) {
          const bacteriumX = bacterium.getX();
          const bacteriumY = bacterium.getY();
          
          // Calculate pull direction (toward zoa center)
          const pullDirX = (this.x - bacteriumX);
          const pullDirY = (this.y - bacteriumY);
          const pullDist = Math.sqrt(pullDirX * pullDirX + pullDirY * pullDirY);
          
          if (pullDist > 0) {
            const normalizedPullX = pullDirX / pullDist;
            const normalizedPullY = pullDirY / pullDist;
            
            // Pull strength based on number of hairs grabbing (more hairs = stronger pull)
            // Normalize to 0-1 range, with 2 hairs = 0.5 strength, more hairs = stronger
            const pullStrength = Math.min(1.0, 0.5 + (grabStates.length - 2) * 0.25);
            
            bacterium.applyPullForce(normalizedPullX, normalizedPullY);
          }
        }
      }
    }
    
    // Note: We don't immediately clear attack state for stentas here
    // The connection timer in stenta will handle disconnection gracefully
    // This prevents flickering if hairs temporarily move away
  }

  public renderWithBacteria(ctx: CanvasRenderingContext2D, bacteria: Array<any>): void {
    // Generate amoeba shape points
    const points: { x: number; y: number }[] = [];
    
    for (let i = 0; i < this.numPoints; i++) {
      const angle = (i / this.numPoints) * Math.PI * 2;
      
      // Use multiple sine waves with different frequencies and phases for organic morphing
      const wave1 = Math.sin(this.morphTime * 0.8 + angle * 2) * 0.5;
      const wave2 = Math.sin(this.morphTime * 1.2 + angle * 3) * 0.3;
      const wave3 = Math.sin(this.morphTime * 0.6 + angle * 5) * 0.2;
      
      // Combine waves for organic variation
      const morphOffset = (wave1 + wave2 + wave3) * this.morphAmplitude;
      const currentRadius = this.radius + morphOffset;
      
      const x = this.x + Math.cos(angle) * currentRadius;
      const y = this.y + Math.sin(angle) * currentRadius;
      
      points.push({ x, y });
    }

    // Draw inset layers for edge-following gradient effect
    // INVERTED: darker at edges, lighter in center
    const gradientLayers = 10;
    const maxInset = this.radius * 0.4; // Maximum inset distance
    
    // Light color - lighter blue (innermost/center) for inverted effect
    const centerR = parseInt('A0', 16);  // 160 - lighter center
    const centerG = parseInt('C0', 16);  // 192 - lighter center
    const centerB = parseInt('E0', 16);  // 224 - lighter center
    
    // Dark color at edges - darker blue
    const edgeR = parseInt('50', 16);   // 80 - darker edges
    const edgeG = parseInt('70', 16);   // 112 - darker edges
    const edgeB = parseInt('90', 16);   // 144 - darker edges
    
    // Draw outer shape with darkest color first (translucent ghost effect)
    const outerColor = `rgba(${edgeR}, ${edgeG}, ${edgeB}, 0.2)`;
    
    this.drawZoaShape(ctx, points);
    ctx.fillStyle = outerColor;
    ctx.fill();
    
    // Draw progressively inset lighter layers (translucent, lighter toward center)
    let currentPoints = points;
    for (let layer = 1; layer <= gradientLayers; layer++) {
      const insetProgress = layer / gradientLayers; // 1 = fully inset (center/light color)
      
      // Calculate color: lighter as we go inward, interpolating from edge to center color
      const r = edgeR + Math.floor((centerR - edgeR) * insetProgress);
      const g = edgeG + Math.floor((centerG - edgeG) * insetProgress);
      const b = edgeB + Math.floor((centerB - edgeB) * insetProgress);
      // Translucent ghost effect - lighter in center with opacity variation
      const alpha = 0.15 + (insetProgress * 0.2); // 0.15 to 0.35
      const color = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      
      // Generate inset points for this layer
      const layerInset = maxInset / gradientLayers;
      currentPoints = this.generateInsetPoints(currentPoints, layerInset);
      
      // Draw inset layer
      this.drawZoaShape(ctx, currentPoints);
      ctx.fillStyle = color;
      ctx.fill();
    }
    
    // Draw static dots inside blob (positioned relative to blob center)
    // Use clipping to keep dots within blob shape
    ctx.save();
    this.drawZoaShape(ctx, points);
    ctx.clip();
    
    // Dot color: whiteish blue (translucent for ghost effect)
    const dotR = parseInt('B0', 16);  // 176
    const dotG = parseInt('D0', 16);  // 208
    const dotB = parseInt('E8', 16);  // 232
    const dotColor = `rgba(${dotR}, ${dotG}, ${dotB}, 0.3)`;
    
    ctx.fillStyle = dotColor;
    // Maximum distance from center to avoid gradient area (with extra padding)
    const maxDotDistance = this.radius * 0.55;
    
    for (const dot of this.dots) {
      // Add random movement synchronized with blob morphing
      // Use morphTime to create smooth, organic movement
      const movementSpeed = 0.15; // Movement amplitude relative to morph speed
      const angleOffset = Math.sin(this.morphTime * 0.5 + dot.baseAngle * 3) * movementSpeed;
      const distanceOffset = Math.cos(this.morphTime * 0.7 + dot.baseDistance * 5) * movementSpeed * 0.3;
      
      // Calculate new position with movement
      const currentAngle = dot.baseAngle + angleOffset;
      const currentDistance = Math.max(0, Math.min(maxDotDistance / this.radius, dot.baseDistance + distanceOffset));
      
      let dotX = this.x + Math.cos(currentAngle) * currentDistance * this.radius;
      let dotY = this.y + Math.sin(currentAngle) * currentDistance * this.radius;
      
      // Check distance from center to ensure dot stays in inner area (avoiding gradient)
      const dx = dotX - this.x;
      const dy = dotY - this.y;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // If dot is too far from center (in gradient area), move it inward
      if (distance > maxDotDistance) {
        const normalizedDx = dx / distance;
        const normalizedDy = dy / distance;
        dotX = this.x + normalizedDx * maxDotDistance;
        dotY = this.y + normalizedDy * maxDotDistance;
        // Update normalized coordinates
        dot.relX = (dotX - this.x) / this.radius;
        dot.relY = (dotY - this.y) / this.radius;
      }
      
      // Also ensure dot stays inside blob shape
      if (!this.isPointInsideZoa(dotX, dotY, points)) {
        // Move dot towards blob center until it's inside
        const dotDx = dotX - this.x;
        const dotDy = dotY - this.y;
        const dotDistance = Math.sqrt(dotDx * dotDx + dotDy * dotDy);
        if (dotDistance > 0) {
          // Try moving inward in steps, but don't exceed maxDotDistance
          for (let step = 0.1; step <= 1.0; step += 0.1) {
            const testX = this.x + dotDx * (1 - step);
            const testY = this.y + dotDy * (1 - step);
            const testDistance = Math.sqrt((testX - this.x) ** 2 + (testY - this.y) ** 2);
            if (this.isPointInsideZoa(testX, testY, points) && testDistance <= maxDotDistance) {
              dotX = testX;
              dotY = testY;
              // Update normalized coordinates
              dot.relX = (dotX - this.x) / this.radius;
              dot.relY = (dotY - this.y) / this.radius;
              break;
            }
          }
        }
      }
      
      ctx.beginPath();
      ctx.arc(dotX, dotY, dot.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    
    ctx.restore();
    
    // Draw border with darker blue tone (ghost border)
    this.drawZoaShape(ctx, points);
    ctx.strokeStyle = '#A0C0E0'; // Darker blue border for ghost effect
    ctx.lineWidth = 1;
    ctx.stroke();

    // Draw hairs around the zoa perimeter with bacterium interaction
    this.drawHairs(ctx, points, bacteria);
  }

  /**
   * Draw wiggling hairs around the zoa perimeter with bacterium grabbing
   */
  private drawHairs(ctx: CanvasRenderingContext2D, zoaPoints: { x: number; y: number }[], bacteria: Array<any>): void {
    const hairLength = Zoa.BASE_HAIR_LENGTH;
    const hairSpacing = 10; // Spaced 10px apart
    const hairColor = '#A0C0E0'; // Darker blue for ghost effect, matching border
    
    ctx.strokeStyle = hairColor;
    ctx.lineWidth = 1;
    
    // Calculate total perimeter length
    let totalPerimeter = 0;
    for (let i = 0; i < zoaPoints.length; i++) {
      const p1 = zoaPoints[i];
      const p2 = zoaPoints[(i + 1) % zoaPoints.length];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      totalPerimeter += Math.sqrt(dx * dx + dy * dy);
    }
    
    // Calculate number of hairs based on spacing
    const numHairs = Math.floor(totalPerimeter / hairSpacing);
    
    // Use maximum hair length as grab radius (hairs can reach up to 3x starting length)
    const grabRadius = Zoa.MAX_HAIR_LENGTH;
    
    // Update grab states (already done in applyHairPullForces, but do it again in case rendering happens first)
    this.updateGrabStates(zoaPoints, bacteria, hairLength, hairSpacing, grabRadius);
    
    // Draw hairs with smooth interpolation
    let currentDistance = 0;
    let hairIndex = 0;
    
    for (let i = 0; i < zoaPoints.length && hairIndex < numHairs; i++) {
      const p1 = zoaPoints[i];
      const p2 = zoaPoints[(i + 1) % zoaPoints.length];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const segmentLength = Math.sqrt(dx * dx + dy * dy);
      
      // Draw hairs along this segment
      while (currentDistance < segmentLength && hairIndex < numHairs) {
        // Position along segment
        const t = currentDistance / segmentLength;
        const baseX = p1.x + dx * t;
        const baseY = p1.y + dy * t;
        
        // Calculate direction from zoa center to this point (outward direction)
        const centerDx = baseX - this.x;
        const centerDy = baseY - this.y;
        const centerDist = Math.sqrt(centerDx * centerDx + centerDy * centerDy);
        const outwardX = centerDx / centerDist;
        const outwardY = centerDy / centerDist;
        
        // Check if this hair is assigned to grab a bacterium
        let grabX = 0;
        let grabY = 0;
        let grabStrength = 0;
        let isGrabbing = false;
        
        for (const [, grabStates] of this.hairGrabStates.entries()) {
          const grabState = grabStates.find(gs => gs.hairIndex === hairIndex);
          if (grabState) {
            isGrabbing = true;
            
            // Smooth interpolation toward target (smooth movement)
            const smoothingFactor = 0.08; // Lower = smoother but slower (reduced for slower movement)
            grabState.currentX += (grabState.targetX - grabState.currentX) * smoothingFactor;
            grabState.currentY += (grabState.targetY - grabState.currentY) * smoothingFactor;
            
            // Clamp grab state position to maximum hair length
            const hairDx = grabState.currentX - grabState.baseX;
            const hairDy = grabState.currentY - grabState.baseY;
            const hairDistance = Math.sqrt(hairDx * hairDx + hairDy * hairDy);
            if (hairDistance > Zoa.MAX_HAIR_LENGTH) {
              const normalizedDx = hairDx / hairDistance;
              const normalizedDy = hairDy / hairDistance;
              grabState.currentX = grabState.baseX + normalizedDx * Zoa.MAX_HAIR_LENGTH;
              grabState.currentY = grabState.baseY + normalizedDy * Zoa.MAX_HAIR_LENGTH;
            }
            
            // Calculate grab direction from base to current position
            const dxToTarget = grabState.currentX - baseX;
            const dyToTarget = grabState.currentY - baseY;
            const distToTarget = Math.sqrt(dxToTarget * dxToTarget + dyToTarget * dyToTarget);
            
            if (distToTarget > 0) {
              grabX = dxToTarget;
              grabY = dyToTarget;
              // Calculate grab strength based on distance relative to max hair length
              grabStrength = Math.min(1.0, distToTarget / Zoa.MAX_HAIR_LENGTH);
            }
            break; // Only one bacterium per hair
          }
        }
        
        // Calculate zoa's movement direction and speed
        const zoaSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        let leanX = 0;
        let leanY = 0;
        
        // If zoa is moving and not grabbing, calculate a subtle lean
        if (zoaSpeed > 0.001 && !isGrabbing) {
          // Normalize velocity to get direction
          const moveDirX = this.vx / zoaSpeed;
          const moveDirY = this.vy / zoaSpeed;
          
          // Calculate angle between outward direction and movement direction
          const dotProduct = outwardX * moveDirX + outwardY * moveDirY;
          
          // Only apply backward lean to hairs that are already trailing
          // (dot product < 0 means hair is on the trailing side)
          if (dotProduct < 0) {
            // Opposite direction (lean backward) but much reduced
            const oppositeDirX = -moveDirX;
            const oppositeDirY = -moveDirY;
            
            // Lean amount scales with speed, but much more subtle
            const maxLeanAmount = 1.25; // Reduced to 50% of previous value (was 2.5)
            const speedFactor = Math.min(zoaSpeed / this.maxSpeed, 1.0); // 0 to 1
            // Scale by how much this hair is trailing (stronger effect for trailing hairs)
            const trailingFactor = Math.abs(dotProduct); // 0 to 1
            const leanAmount = speedFactor * maxLeanAmount * trailingFactor;
            
            leanX = oppositeDirX * leanAmount;
            leanY = oppositeDirY * leanAmount;
          }
          // Leading hairs (dot product > 0) get no lean, maintaining forward extension
        }
        
        // Add wiggle animation (perpendicular to outward direction)
        // Reduce wiggle when grabbing
        const wiggleAmount = 1.2 * (1.0 - (isGrabbing ? 0.7 : 0)); // Less wiggle when grabbing (reduced from 2)
        const wiggleSpeed = 0.8; // Slower wiggle speed for smoother movement (reduced from 1.5)
        const wiggle = Math.sin(this.morphTime * wiggleSpeed + hairIndex * 0.5) * wiggleAmount;
        const wigglePerpX = -outwardY; // Perpendicular to outward
        const wigglePerpY = outwardX;
        
        // Calculate target hair end position
        // When grabbing: extend toward bacterium, otherwise: extend outward with wiggle and lean
        // IMPORTANT: Always ensure hair extends outward, never inward over zoa body
        let targetHairEndX: number;
        let targetHairEndY: number;
        
        if (isGrabbing && grabStrength > 0.01) {
          // Grabbing: extend toward bacterium, but constrain to outward direction
          const desiredEndX = baseX + grabX + wigglePerpX * wiggle * (1.0 - grabStrength);
          const desiredEndY = baseY + grabY + wigglePerpY * wiggle * (1.0 - grabStrength);
          
          // Calculate distance from zoa center for base and desired end
          const baseDistFromCenter = Math.sqrt(centerDx * centerDx + centerDy * centerDy);
          const desiredDx = desiredEndX - this.x;
          const desiredDy = desiredEndY - this.y;
          const desiredDistFromCenter = Math.sqrt(desiredDx * desiredDx + desiredDy * desiredDy);
          
          // If desired end would be closer to center (overlapping zoa), constrain it
          if (desiredDistFromCenter < baseDistFromCenter) {
            // Constrain to extend outward only - blend grab direction with outward direction
            const blendFactor = 0.5; // How much to blend grab with outward
            const blendedDirX = (grabX / Math.max(Math.abs(grabX), Math.abs(grabY))) * blendFactor + outwardX * (1 - blendFactor);
            const blendedDirY = (grabY / Math.max(Math.abs(grabX), Math.abs(grabY))) * blendFactor + outwardY * (1 - blendFactor);
            const blendedDist = Math.sqrt(blendedDirX * blendedDirX + blendedDirY * blendedDirY);
            const normalizedBlendedX = blendedDirX / blendedDist;
            const normalizedBlendedY = blendedDirY / blendedDist;
            
            // Extend outward with grab influence, ensuring we don't go inward
            targetHairEndX = baseX + normalizedBlendedX * hairLength * (1.0 + grabStrength * 0.15) + wigglePerpX * wiggle * (1.0 - grabStrength);
            targetHairEndY = baseY + normalizedBlendedY * hairLength * (1.0 + grabStrength * 0.15) + wigglePerpY * wiggle * (1.0 - grabStrength);
          } else {
            // Desired end is outward, safe to use
            targetHairEndX = desiredEndX;
            targetHairEndY = desiredEndY;
          }
        } else {
          // Normal: extend outward with wiggle and lean
          targetHairEndX = baseX + outwardX * hairLength + wigglePerpX * wiggle + leanX;
          targetHairEndY = baseY + outwardY * hairLength + wigglePerpY * wiggle + leanY;
        }
        
        // Final safety check: ensure hair end is never closer to center than base
        // Add safety margin to keep hairs clearly outward
        const finalEndDx = targetHairEndX - this.x;
        const finalEndDy = targetHairEndY - this.y;
        const finalEndDistFromCenter = Math.sqrt(finalEndDx * finalEndDx + finalEndDy * finalEndDy);
        const baseDistFromCenter = Math.sqrt(centerDx * centerDx + centerDy * centerDy);
        const safetyMargin = 3; // Minimum distance hairs must extend outward from base
        
        if (finalEndDistFromCenter < baseDistFromCenter + safetyMargin) {
          // Force outward direction with safety margin
          targetHairEndX = baseX + outwardX * hairLength;
          targetHairEndY = baseY + outwardY * hairLength;
        }
        
        // Clamp hair extension to maximum length (3x starting length)
        const hairDx = targetHairEndX - baseX;
        const hairDy = targetHairEndY - baseY;
        const hairDistance = Math.sqrt(hairDx * hairDx + hairDy * hairDy);
        if (hairDistance > Zoa.MAX_HAIR_LENGTH) {
          // Clamp to maximum length while preserving direction
          const normalizedDx = hairDx / hairDistance;
          const normalizedDy = hairDy / hairDistance;
          targetHairEndX = baseX + normalizedDx * Zoa.MAX_HAIR_LENGTH;
          targetHairEndY = baseY + normalizedDy * Zoa.MAX_HAIR_LENGTH;
        }
        
        // Smooth interpolation toward target position
        let hairEndX: number;
        let hairEndY: number;
        
        if (!this.hairPositions.has(hairIndex)) {
          // Initialize with target position
          this.hairPositions.set(hairIndex, { currentX: targetHairEndX, currentY: targetHairEndY });
          hairEndX = targetHairEndX;
          hairEndY = targetHairEndY;
        } else {
          // Interpolate smoothly toward target
          const hairPos = this.hairPositions.get(hairIndex)!;
          const smoothingFactor = 0.12; // Smooth interpolation (lower = slower, smoother)
          hairPos.currentX += (targetHairEndX - hairPos.currentX) * smoothingFactor;
          hairPos.currentY += (targetHairEndY - hairPos.currentY) * smoothingFactor;
          hairEndX = hairPos.currentX;
          hairEndY = hairPos.currentY;
        }
        
        // Draw hair with smooth curve/curl
        ctx.beginPath();
        ctx.moveTo(baseX, baseY);
        
        if (isGrabbing && grabStrength > 0.01) {
          // When grabbing: create a smooth arc/curl toward the bacterium
          // Calculate a control point for the curve to create a natural curl
          const midX = (baseX + hairEndX) / 2;
          const midY = (baseY + hairEndY) / 2;
          
          // Create curl by offsetting the control point perpendicular to the direction
          const curlAmount = hairLength * 0.3 * grabStrength; // Reduced curl amount for smoother look
          const curlDirection = Math.sin(this.morphTime * 0.6 + hairIndex * 0.8); // Slower curl animation (reduced from 1.0)
          
          // Perpendicular direction for curl
          const dirX = hairEndX - baseX;
          const dirY = hairEndY - baseY;
          const dirLength = Math.sqrt(dirX * dirX + dirY * dirY);
          if (dirLength > 0) {
            const perpX = -dirY / dirLength;
            const perpY = dirX / dirLength;
            
            // Control point offset for curl
            const controlX = midX + perpX * curlAmount * curlDirection;
            const controlY = midY + perpY * curlAmount * curlDirection;
            
            // Use quadratic curve for smooth arc
            ctx.quadraticCurveTo(controlX, controlY, hairEndX, hairEndY);
          } else {
            ctx.lineTo(hairEndX, hairEndY);
          }
        } else {
          // Normal hair: slight curve for organic feel
          const midX = (baseX + hairEndX) / 2;
          const midY = (baseY + hairEndY) / 2;
          
          // Small perpendicular offset for natural wave
          const waveAmount = 1.0; // Reduced for smoother, subtler movement
          const waveDirection = Math.sin(this.morphTime * 0.8 + hairIndex * 0.5); // Slower wave (reduced from 1.5)
          
          const dirX = hairEndX - baseX;
          const dirY = hairEndY - baseY;
          const dirLength = Math.sqrt(dirX * dirX + dirY * dirY);
          if (dirLength > 0) {
            const perpX = -dirY / dirLength;
            const perpY = dirX / dirLength;
            
            const controlX = midX + perpX * waveAmount * waveDirection;
            const controlY = midY + perpY * waveAmount * waveDirection;
            
            ctx.quadraticCurveTo(controlX, controlY, hairEndX, hairEndY);
          } else {
            ctx.lineTo(hairEndX, hairEndY);
          }
        }
        
        ctx.stroke();
        
        // Move to next hair position
        currentDistance += hairSpacing;
        hairIndex++;
      }
      
      // Move to next segment
      currentDistance -= segmentLength;
    }
  }
}

