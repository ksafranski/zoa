export class Blob {
  private x: number;
  private y: number;
  private vx: number = 0;
  private vy: number = 0;
  private radius: number = 30;
  private baseMaxSpeed: number = 0.08; // Base max speed (pixels per millisecond) - slower movement
  private maxSpeed: number = 0.08; // Current max speed (scaled by distance)
  private minSpeed: number = 0.01; // Minimum drift speed - gentle drift
  private accelerationTime: number = 500; // Acceleration phase (ms) - elongated for smoother acceleration
  private baseDecelerationTime: number = 3500; // Base deceleration time (ms) - scales with distance
  private decelerationTime: number = 3500; // Current deceleration time (scaled by distance)
  private movePhase: 'turning' | 'accelerating' | 'maintaining' | 'decelerating' | 'drifting' = 'drifting';
  private phaseTimer: number = 0;
  private targetVx: number = 0;
  private targetVy: number = 0;
  private targetX: number | null = null;
  private targetY: number | null = null;
  private totalDistance: number = 0;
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

  constructor(x: number, y: number, maxWidth: number, maxHeight: number) {
    this.x = x;
    this.y = y;
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  public setBounds(maxWidth: number, maxHeight: number): void {
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  /**
   * Calculate speed multiplier based on distance in blob widths
   * 1 blob width = slower (0.5x), 5+ blob widths = faster (1.5x)
   */
  private calculateSpeedMultiplier(distance: number): number {
    const blobWidth = this.radius * 2;
    const distanceInWidths = distance / blobWidth;
    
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
    const blobWidth = this.radius * 2;
    const distanceInWidths = distance / blobWidth;
    
    // Scale deceleration time: shorter for short distances, longer for long distances
    // At 1 blob width: 0.3x deceleration time (faster deceleration)
    // At 5+ blob widths: 1.0x deceleration time (normal deceleration)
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
   * Calculate turn distance information
   * Returns an object with forward progress and extra distance traveled during turn
   * Accounts for changing speed during acceleration for more accurate wide turn calculations
   */
  private calculateTurnDistance(currentDirection: number, targetDirection: number, maxSpeed: number): { forwardProgress: number; extraDistance: number } {
    // Calculate angle difference (normalized to -PI to PI)
    let angleDiff = targetDirection - currentDirection;
    while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
    
    // If no significant turn needed, return zeros
    if (Math.abs(angleDiff) < 0.01) {
      return { forwardProgress: 0, extraDistance: 0 };
    }
    
    const totalAngle = Math.abs(angleDiff);
    
    // For wider turns, we need to account for the fact that speed increases during acceleration
    // and turn radius changes. We'll integrate over the turn time.
    // Estimate turn time by using average speed first
    const initialSpeed = Math.max(0.001, Math.sqrt(this.vx * this.vx + this.vy * this.vy));
    const avgSpeedEstimate = (initialSpeed + maxSpeed * 0.75) / 2; // Rough estimate
    const avgTurnRateEstimate = this.calculateTurnRate(avgSpeedEstimate);
    const estimatedTurnTime = totalAngle / avgTurnRateEstimate;
    
    // If turn time exceeds acceleration time, the turn continues into maintaining phase
    // For accuracy, we need to account for speed changes during the turn
    let totalArcDistance = 0;
    let totalForwardProgress = 0;
    
    // Sample the turn at multiple points to account for changing speed
    const numSamples = Math.max(5, Math.ceil(totalAngle / (Math.PI / 8))); // More samples for wider turns
    const angleStep = totalAngle / numSamples;
    
    for (let i = 0; i < numSamples; i++) {
      const currentAngle = (i + 0.5) * angleStep; // Sample at midpoint of each step
      const turnProgress = currentAngle / totalAngle;
      
      // Estimate speed at this point in the turn (assuming acceleration)
      // Speed increases during acceleration phase, then maintains
      let speedAtThisPoint: number;
      if (estimatedTurnTime <= this.accelerationTime) {
        // Turn completes during acceleration
        const accelProgress = turnProgress; // How far through acceleration we are
        const eased = 1 - Math.pow(1 - accelProgress, 3); // Ease-out curve
        speedAtThisPoint = initialSpeed + (maxSpeed * 0.75 - initialSpeed) * eased;
      } else {
        // Turn extends into maintaining phase
        const accelPortion = this.accelerationTime / estimatedTurnTime;
        if (turnProgress <= accelPortion) {
          // Still accelerating
          const accelProgress = turnProgress / accelPortion;
          const eased = 1 - Math.pow(1 - accelProgress, 3);
          speedAtThisPoint = initialSpeed + (maxSpeed * 0.75 - initialSpeed) * eased;
        } else {
          // Maintaining speed
          speedAtThisPoint = maxSpeed * 0.75;
        }
      }
      
      // Calculate turn rate at this speed
      const turnRateAtSpeed = this.calculateTurnRate(speedAtThisPoint);
      const turnRadiusAtSpeed = speedAtThisPoint / turnRateAtSpeed;
      
      // Distance traveled in this angle step
      const stepArcDistance = turnRadiusAtSpeed * angleStep;
      totalArcDistance += stepArcDistance;
      
      // Forward progress in this step (component along target direction)
      // At angle currentAngle from start (0 to totalAngle), we're at direction start + currentAngle
      // Forward component along target direction is cos(target - current_direction)
      // Since target = start + totalAngle, forward component = cos(totalAngle - currentAngle)
      const remainingAngle = totalAngle - currentAngle;
      // Use cos for forward component, but clamp to avoid negative values for very wide turns
      const forwardComponent = Math.max(0, Math.cos(remainingAngle));
      totalForwardProgress += stepArcDistance * forwardComponent;
    }
    
    let forwardProgress = totalForwardProgress;
    let extraDistance = totalArcDistance - forwardProgress;
    
    // For wider turns, add a safety margin to ensure we don't stop short
    // The wider the turn, the more conservative we need to be
    if (totalAngle > Math.PI / 2) { // Wider than 90 degrees
      // Add extra margin: for 180° turns, add ~20% more extra distance
      // Scale margin from 0% at 90° to 20% at 180°
      const marginFactor = Math.min(0.2, (totalAngle - Math.PI / 2) / (Math.PI / 2) * 0.2);
      extraDistance *= (1 + marginFactor);
    }
    
    return { forwardProgress, extraDistance };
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
    // Calculate direction from blob to click point
    const dx = x - this.x;
    const dy = y - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    if (distance > 0) {
      // Store target position and total distance
      this.targetX = x;
      this.targetY = y;
      this.totalDistance = distance;
      
      // Calculate speed multiplier based on distance in blob widths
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
          const blobWidth = this.radius * 2;
          const distanceInWidths = distanceToTarget / blobWidth;
          // For longer distances, we need proportionally tighter alignment
          const distanceFactor = Math.min(1.0, distanceInWidths / 10); // Scale up to 10 blob widths
          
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
            // At 10+ blob widths, reduce threshold by additional 40%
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

    // Create gradient
    const gradient = ctx.createRadialGradient(
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      0,
      this.x,
      this.y,
      this.radius + this.morphAmplitude
    );
    gradient.addColorStop(0, '#ff6b9d');
    gradient.addColorStop(0.7, '#c44569');
    gradient.addColorStop(1, '#8b2a4a');

    // Draw amoeba shape
    ctx.fillStyle = gradient;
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
    ctx.fill();

    // Draw a subtle highlight on the amoeba
    const highlightGradient = ctx.createRadialGradient(
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      0,
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      this.radius * 0.6
    );
    highlightGradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
    highlightGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    
    ctx.fillStyle = highlightGradient;
    ctx.beginPath();
    ctx.arc(
      this.x - this.radius * 0.3,
      this.y - this.radius * 0.3,
      this.radius * 0.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

